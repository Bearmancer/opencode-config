import { resolve } from "node:path";
import { runHook } from "../../lib/claude-hook.js";
import { plain } from "../../lib/plain-path.js";

const shellTool = () => (/(^|[\\/])(bash|sh|zsh|dash)(\.exe)?$/i.test(process.env.SHELL || "") ? "Bash" : "PowerShell");

function claudeCall(tool, input, cwd) {
	if (tool === "read") return { tool_name: "Read", tool_input: { file_path: plain(input.path) }, cwd };
	if (tool === "grep") {
		const tool_input = {
			...input,
			path: plain(input.path),
			glob: input.include ?? input.glob,
			output_mode: "content",
		};
		return { tool_name: "Grep", tool_input, cwd };
	}
	return {
		tool_name: shellTool(),
		tool_input: { command: input.command },
		cwd: resolve(cwd, plain(input.workdir) ?? "."),
	};
}

export default {
	id: "secret-guard",
	async setup(ctx) {
		await ctx.tool.hook("execute.before", async (event) => {
			const tool = String(event.tool);
			const input = (tool.startsWith("automation_") ? event.input?.action : event.input) || {};
			if (!["shell", "bash", "read", "grep"].includes(tool) && input.type !== "shell") return;
			let output;
			try {
				const session = await ctx.session.get({ sessionID: event.sessionID }).catch(() => null);
				const cwd = session?.location?.directory ?? ctx.location.directory;
				output = await runHook("secret-guard", claudeCall(tool, input, cwd));
			} catch (error) {
				throw new Error(
					`secret-guard could not check this call (${error.message}), so it is blocked: do not print secret values.`,
				);
			}
			const verdict = output.hookSpecificOutput;
			if (verdict?.permissionDecision === "deny") {
				throw new Error(`secret-guard: ${verdict.permissionDecisionReason}`);
			}
		});
	},
};
