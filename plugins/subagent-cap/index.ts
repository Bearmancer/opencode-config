import { Plugin } from "@opencode/plugin"

const MAX = 2
const TOOLS = ["subagent", "task"]
const WAIT_MS = 10 * 60 * 1000
const RESERVE_MS = 30 * 1000
const POLL_MS = 500

type Ticket = { caller: string; cancelled: boolean }

export default Plugin.define({
  id: "subagent-cap",
  async setup(ctx: any) {
    const parentOf = new Map<string, string | undefined>()
    const running = new Map<string, string>() // descendant sessionID -> chat root
    const reserved: { root: string; expires: number }[] = []
    const queues = new Map<string, Ticket[]>()

    const parentID = async (id: string) => {
      if (!parentOf.has(id)) parentOf.set(id, (await ctx.session.get({ sessionID: id })).parentID)
      return parentOf.get(id)
    }
    const rootOf = async (id: string) => {
      for (let p = await parentID(id); p; p = await parentID(id)) id = p
      return id
    }
    const count = (root: string) => {
      for (let i = reserved.length - 1; i >= 0; i--) if (reserved[i].expires <= Date.now()) reserved.splice(i, 1)
      return [...running.values()].filter((r) => r === root).length + reserved.filter((r) => r.root === root).length
    }
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

    await ctx.tool.hook("execute.before", async (event: any) => {
      if (!TOOLS.includes(event.tool)) return
      const root = await rootOf(event.sessionID)
      const ticket: Ticket = { caller: event.sessionID, cancelled: false }
      const queue = queues.get(root) ?? []
      queues.set(root, queue)
      queue.push(ticket)
      const deadline = Date.now() + WAIT_MS
      try {
        while (queue[0] !== ticket || count(root) >= MAX) {
          if (ticket.cancelled) throw new Error("subagent call interrupted")
          if (Date.now() >= deadline) {
            const ids = [...running].filter(([, r]) => r === root).map(([id]) => id).join(", ")
            throw new Error(`subagent cap (${MAX}) wait timeout - still running: ${ids}`)
          }
          await sleep(POLL_MS)
        }
        reserved.push({ root, expires: Date.now() + RESERVE_MS })
      } finally {
        queue.splice(queue.indexOf(ticket), 1)
        if (!queue.length) queues.delete(root)
      }
    })

    const controller = new AbortController()
    void (async () => {
      for await (const e of ctx.event.subscribe({
        signal: controller.signal,
        types: [
          "session.created",
          "session.execution.started",
          "session.execution.succeeded",
          "session.execution.failed",
          "session.execution.interrupted",
          "session.idle",
          "session.deleted",
        ],
      })) {
        try {
          const id: string = e.data.sessionID
          if (e.type === "session.created" || e.type === "session.execution.started") {
            if (e.type === "session.created") parentOf.set(id, e.data.parentID)
            const root = await rootOf(id)
            if (root === id) continue
            running.set(id, root)
            if (e.type === "session.created") {
              const i = reserved.findIndex((r) => r.root === root)
              if (i >= 0) reserved.splice(i, 1)
            }
          } else {
            running.delete(id)
            if (e.type === "session.execution.interrupted")
              for (const q of queues.values()) for (const t of q) if (t.caller === id) t.cancelled = true
          }
        } catch {
          // a lookup failed for a session that is gone; the next event self-corrects
        }
      }
    })()
    return () => controller.abort()
  },
})
