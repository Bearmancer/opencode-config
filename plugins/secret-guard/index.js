// Key guard: OpenCode adapter for Claude Code's secret guard, so both apps follow one rule set.
// The rules and their known limits live in ~/.claude/hooks/secret-guard.mjs.
// OpenCode loads this file from the plugins folder.
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// what the original's fail-closed branch looks for
const RISKY = /\.secrets|\benv\b|environ|printenv|\$env:|process\.env/i;

// OpenCode's shell tool runs $SHELL when it is set and PowerShell otherwise (opencode.jsonc sets no shell).
const shellTool = () => (/(^|[\\/])(bash|sh|zsh|dash)(\.exe)?$/i.test(process.env.SHELL || "") ? "Bash" : "PowerShell");

// OpenCode's name for a path on this PC is local:, which the guard does not know
const plain = (p) => p?.replace(/^local:/i, "");

// OpenCode tool and input names to Claude's. OpenCode's grep prints matching lines, hence "content".
// The guard judges a shell command by its text, so a shell call's workdir is not passed on.
function claudeCall(tool, input, cwd) {
  if (tool === "read") return { tool_name: "Read", tool_input: { file_path: plain(input.path) }, cwd };
  if (tool === "grep") return { tool_name: "Grep", tool_input: { ...input, path: plain(input.path), output_mode: "content" }, cwd };
  return { tool_name: shellTool(), tool_input: { command: input.command }, cwd };
}

export default {
  id: "secret-guard",
  async setup(ctx) {
    let decide;
    try {
      ({ decide } = await import(pathToFileURL(join(homedir(), ".claude/hooks/secret-guard.mjs")).href));
    } catch (error) {
      decide = () => {
        throw error;
      };
    }
    await ctx.tool.hook("execute.before", async (event) => {
      const tool = String(event.tool);
      if (!["shell", "bash", "read", "grep"].includes(tool)) return;
      const input = event.input || {};
      let verdict;
      try {
        const session = await ctx.session.get({ sessionID: event.sessionID }).catch(() => null);
        verdict = decide(claudeCall(tool, input, session?.location?.directory ?? ctx.location.directory));
      } catch (error) {
        if (!RISKY.test(JSON.stringify(input))) return;
        throw new Error(
          `secret-guard could not check this call (${error.message}) and it mentions the secrets dir or the environment, so it is blocked: do not print secret values.`,
        );
      }
      if (verdict.decision === "deny") throw new Error(`secret-guard: ${verdict.reason}`);
    });
  },
};
