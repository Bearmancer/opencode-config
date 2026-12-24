// Owner ban: creating and deleting GitHub repos are the owner's actions alone.
// The rule and its known limits live in hooks/repo-guard.mjs, its shell parser in ~/.claude/hooks/shell-statements.mjs.
// OpenCode loads this file from the plugins folder.
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { decide } from "../../hooks/repo-guard.mjs";

export default {
  id: "gh-repo-ban",
  async setup(ctx) {
    let statements;
    try {
      ({ statements } = await import(pathToFileURL(join(homedir(), ".claude/hooks/shell-statements.mjs")).href));
    } catch (error) {
      statements = () => {
        throw error;
      };
    }
    await ctx.tool.hook("execute.before", (event) => {
      const tool = String(event.tool);
      if (tool !== "bash" && tool !== "shell") return;
      const command = String(event.input?.command || "");
      let reason;
      try {
        // judged in both shell dialects: either one finding a repo change blocks
        reason = ["Bash", "PowerShell"]
          .map((tool_name) => decide({ tool_name, tool_input: { command } }, statements))
          .find((verdict) => verdict.decision === "deny")?.reason;
      } catch (error) {
        if (/\bgh(\.exe)?\b[\s\S]*\b(repo|api)\b/i.test(command)) {
          reason = `the rule could not run (${error.message}) and this call mentions gh repo or gh api.`;
        }
      }
      if (reason) throw new Error(`gh-repo-ban: ${reason}`);
    });
  },
};
