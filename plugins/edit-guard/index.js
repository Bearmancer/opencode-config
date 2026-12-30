import { homedir } from "node:os";
import { resolve } from "node:path";
import { runHook } from "../../lib/claude-hook.js";
import { plain } from "../../lib/plain-path.js";

const header = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/;

const targets = (tool, input) =>
	tool === "patch"
		? String(input.patchText).split("\n").flatMap((line) => line.trim().match(header)?.[1].trim() ?? [])
		: [input.path];

export default {
	id: "edit-guard",
	async setup(ctx) {
		await ctx.tool.hook("execute.before", async (event) => {
			const tool = String(event.tool);
			if (!["edit", "write", "patch"].includes(tool)) return;
			try {
				const files = targets(tool, event.input);
				if (!files.length) throw new Error("no file path found");
				const session = await ctx.session.get({ sessionID: event.sessionID });
				for (const file of files) {
					const path = plain(file).replace(/^~(?=$|[\\/])/, homedir());
					await runHook("edit-guard", {
						tool_input: { file_path: resolve(session.location.directory, path) },
					});
				}
			} catch (error) {
				throw new Error(`edit-guard: ${error.message}`);
			}
		});
	},
};
