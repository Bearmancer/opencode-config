import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

export const runHook = (name, input) =>
	new Promise((resolve, reject) => {
		const child = execFile(
			"bun",
			[`${name}.mjs`],
			{ cwd: join(homedir(), ".claude/hooks"), timeout: 10_000, windowsHide: true },
			(error, stdout, stderr) => {
				if (error) return reject(new Error(stderr.trim() || error.message));
				try {
					resolve(stdout.trim() ? JSON.parse(stdout) : {});
				} catch (error) {
					reject(error);
				}
			},
		);
		child.stdin.on("error", () => {});
		child.stdin.end(JSON.stringify(input));
	});
