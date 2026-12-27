import { Plugin } from "@opencode/plugin"

const MAX = 2 // per chat

export default Plugin.define({
  id: "subagent-cap",
  async setup(ctx: any) {
    const running = new Map<string, string>() // subagent -> its chat
    let starting: { chat: string; at: number }[] = [] // allowed, not started yet

    const chatOf = async (id: string) => {
      for (let s; (s = await ctx.session.get({ sessionID: id })).parentID; ) id = s.parentID
      return id
    }

    await ctx.tool.hook("execute.before", async ({ tool, sessionID }: any) => {
      if (tool !== "subagent" && tool !== "task") return
      const chat = await chatOf(sessionID)
      starting = starting.filter((s) => s.at > Date.now() - 30_000)
      const used = [...running.values(), ...starting.map((s) => s.chat)].filter((c) => c === chat).length
      if (used >= MAX) throw new Error(`${MAX} subagents already running in this chat. Retry when one finishes.`)
      starting.push({ chat, at: Date.now() })
    })

    const controller = new AbortController()
    void (async () => {
      const types = ["execution.started", "execution.succeeded", "execution.failed", "execution.interrupted", "deleted"].map((t) => `session.${t}`)
      for await (const { type, data } of ctx.event.subscribe({ types, signal: controller.signal })) {
        const id = data.sessionID
        if (!type.endsWith("started")) {
          running.delete(id)
          continue
        }
        const chat = await chatOf(id).catch(() => id)
        if (chat === id) continue
        running.set(id, chat)
        const i = starting.findIndex((s) => s.chat === chat)
        if (i >= 0) starting.splice(i, 1)
      }
    })()
    return () => controller.abort()
  },
})
