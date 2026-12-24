// Pull request guard: OpenCode adapter for Claude Code's pr-guard, so both apps follow one rule set.
// The rules and their known limits live in ~/.claude/hooks/pr-guard.mjs.
// OpenCode loads this file from the plugins folder.
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// the shell OpenCode runs commands in, as the secret-guard plugin reads it
const shellTool = () => (/(^|[\\/])(bash|sh|zsh|dash)(\.exe)?$/i.test(process.env.SHELL || "") ? "Bash" : "PowerShell");

const EDIT_TOOLS = new Set(["write", "edit", "multiedit", "patch", "apply_patch"]);

// OpenCode's name for a path on this PC is local:, and Git Bash writes C:/ as /c/
const plain = (p) => p?.replace(/^local:/i, "").replace(/^\/([a-z])(?=\/|$)/i, "$1:/");

// one OpenCode call as the Claude calls it amounts to
function claudeCalls(tool, input, directory) {
  const cwd = directory;
  if (EDIT_TOOLS.has(tool)) {
    const patched = String(input.patchText ?? "").matchAll(/^\s*\*\*\* (?:(?:Add|Update|Delete) File|Move to): *(.+?)\s*$/gm);
    const paths = [input.path, ...[...patched].map((m) => m[1])].filter(Boolean);
    return paths.map((p) => ({ tool_name: "Write", tool_input: { file_path: plain(p) }, cwd }));
  }
  if (tool === "ast_grep_replace") {
    const paths = input.paths?.length ? input.paths : ["."];
    return paths.map((p) => ({ tool_name: tool, tool_input: { path: plain(p), dryRun: input.dryRun ?? true }, cwd }));
  }
  const start = input.workdir ? resolve(directory, plain(input.workdir)) : directory;
  return [{ tool_name: shellTool(), tool_input: { command: String(input.command || "") }, cwd: start }];
}

export default {
  id: "pr-guard",
  async setup(ctx) {
    let decide;
    try {
      ({ decide } = await import(pathToFileURL(join(homedir(), ".claude/hooks/pr-guard.mjs")).href));
    } catch (error) {
      decide = () => {
        throw error;
      };
    }
    await ctx.tool.hook("execute.before", async (event) => {
      const tool = String(event.tool);
      const shell = tool === "bash" || tool === "shell";
      if (!shell && !EDIT_TOOLS.has(tool) && tool !== "ast_grep_replace") return;
      const input = event.input || {};
      let reason;
      try {
        const session = await ctx.session.get({ sessionID: event.sessionID }).catch(() => null);
        const directory = session?.location?.directory ?? ctx.location.directory;
        reason = claudeCalls(tool, input, directory)
          .map((call) => decide(call))
          .find((verdict) => verdict.decision === "deny")?.reason;
      } catch (error) {
        if (!shell || /\bgit\b[\s\S]*\b(?:commit|push|merge)\b/i.test(String(input.command))) {
          reason = `pr-guard could not check this call (${error.message}), so it is blocked.`;
        }
      }
      if (reason) throw new Error(reason);
    });
  },
};
