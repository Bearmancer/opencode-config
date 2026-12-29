import { runHook } from "../../lib/claude-hook.js";

const reason =
	"Do not ask questions as text. Ask them again with the question tool, recommended option first and labelled (Recommended).";

async function check(ctx, sessionID) {
	const session = await ctx.session.get({ sessionID });
	if (session.parentID || session.location.directory !== ctx.location.directory) return;
	const messages = await ctx.session.context({ sessionID });
	const reply = messages.findLast((message) => message.type === "assistant");
	if (!reply) return;
	const turn = messages.slice(messages.findLastIndex((message) => message.type === "user") + 1);
	const output = await runHook("ask-guard", {
		stop_hook_active: turn.some((message) => message.type === "synthetic" && message.text === reason),
		last_assistant_message: reply.content.flatMap((part) => (part.type === "text" ? part.text : [])).join("\n"),
	});
	if (output.decision === "block") await ctx.session.synthetic({ sessionID, text: reason, resume: true });
}

export default {
	id: "ask-guard",
	async setup(ctx) {
		const controller = new AbortController();
		void (async () => {
			const types = ["session.execution.succeeded"];
			for await (const event of ctx.event.subscribe({ types, signal: controller.signal })) {
				await check(ctx, event.data.sessionID).catch((error) => console.error("ask-guard:", error.message));
			}
		})().catch((error) => controller.signal.aborted || console.error("ask-guard:", error.message));
		return () => controller.abort();
	},
};
