import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const RISKY = /\.secrets|\benv\b|environ|printenv|\$env:|process\.env/i;

const shellTool = () => (/(^|[\\/])(bash|sh|zsh|dash)(\.exe)?$/i.test(process.env.SHELL || "") ? "Bash" : "PowerShell");

const plain = (p) => p?.replace(/^local:/i, "");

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
	return { tool_name: shellTool(), tool_input: { command: input.command }, cwd: resolve(cwd, input.workdir ?? ".") };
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
