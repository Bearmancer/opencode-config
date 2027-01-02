// Fails while a retained deny rule is missing from opencode.jsonc: these blocks are protection the owner chose (see AGENTS.md "Retained blocks").
import { readFile } from "node:fs/promises";

const retained = [
	["edit", "AGENTS.md"],
	["edit", "*/AGENTS.md"],
	["edit", "CLAUDE.md"],
	["edit", "*/CLAUDE.md"],
	["edit", ".claude/*"],
	["edit", "*/.claude/*"],
	["edit", "*.agents/skills/*"],
	["read", "*.env"],
	["read", "*.env.*"],
	["read", "*/.secrets/*"],
	["shell", "gh repo create *"],
	["shell", "gh repo new *"],
	["shell", "gh repo delete *"],
	["shell", "git * --no-verify*"],
	["shell", "*powershell*"],
	["shell", "*pwsh*"],
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const source = (await readFile(new URL("../opencode.jsonc", import.meta.url), "utf8"))
	.split("\n")
	.filter((line) => !line.trim().startsWith("//"))
	.join("\n");
const missing = retained.filter(
	([action, resource]) =>
		!new RegExp(`"action": "${action}", "resource": "${escape(resource)}", "effect": "deny"`).test(source),
);
if (missing.length) {
	for (const [action, resource] of missing) {
		console.error(
			`opencode.jsonc lost retained deny rule: ${action} ${resource} — restore it, or change the retained list here in the same commit by owner decision.`,
		);
	}
	process.exit(1);
}
console.log(`All ${retained.length} retained deny rules are present in opencode.jsonc.`);
