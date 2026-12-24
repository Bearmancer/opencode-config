import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { Plugin } from "@opencode/plugin"

export default Plugin.define({
  id: "auto-worktree",
  async setup(ctx) {
    const canonical = resolve(ctx.location.project.canonical)
    if (resolve(ctx.location.directory) !== canonical) return
    if (!existsSync(join(canonical, ".git"))) return

    const moves = new Map<string, Promise<void>>()
    const controller = new AbortController()

    const ensureMoved = (sessionID: string, projectID: string) => {
      const existing = moves.get(sessionID)
      if (existing) return existing
      const move = (async () => {
        try {
          const session = await ctx.session.get({ sessionID })
          if (session.parentID || session.metadata?.magic_context) return
          if (session.projectID !== projectID || session.subpath || resolve(session.location.directory) !== canonical) return
          const created = await ctx.worktree.create({ projectID, name: `chat-${sessionID.slice(-8)}` })
          await ctx.session.move({ sessionID, directory: created.directory })
        } catch (error) {
          console.error("auto-worktree:", sessionID, error)
        }
      })()
      moves.set(sessionID, move)
      return move
    }

    const reg = await ctx.session.hook("prompt", async (event) => {
      try {
        await ensureMoved(event.sessionID, ctx.location.project.id)
      } catch {}
    })

    void (async () => {
      for await (const event of ctx.event.subscribe({ types: ["session.created"], signal: controller.signal })) {
        void ensureMoved(event.data.sessionID, ctx.location.project.id)
      }
    })()
    return async () => {
      controller.abort()
      await reg.dispose()
    }
  },
})
