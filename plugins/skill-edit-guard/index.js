// Owner guard: no direct edits into ~/.agents/skills, by tool or by shell.
// Installed skills are read-only material; changes to them go to the owner.
// Registered in ~/.config/opencode/opencode.jsonc plugins.

const HOME = () =>
  String(process.env.USERPROFILE || process.env.HOME || "")
    .replace(/[\\/]+$/, "")
    .replace(/\//g, "\\")
    .toLowerCase();

const norm = (s) => String(s).replace(/\//g, "\\").toLowerCase();

const MUTATOR_TOOLS = new Set(["write", "edit", "multiedit", "patch", "apply_patch"]);

const SHELL_MUTATION =
  /(^|[;&|]\s*)(rm|del|erase|rmdir|mv|cp|move|copy|ren|rename|tee|truncate|dd|sed\s+-i|Remove-Item|Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Rename-Item|Clear-Content)\b/i;

const MESSAGE =
  "skill-edit-guard: ~/.agents/skills is read-only material. Do not edit it directly. Hand the owner the exact file paths, line numbers and replacements (or a patch), then re-read the file after the owner says it is applied; continue only if the change is on disk.";

function targetPaths(input) {
  const out = [];
  for (const key of ["filePath", "path", "file", "target"]) {
    if (typeof input[key] === "string") out.push(input[key]);
  }
  if (Array.isArray(input.edits)) {
    for (const e of input.edits) {
      for (const key of ["filePath", "path", "file"]) {
        if (e && typeof e[key] === "string") out.push(e[key]);
      }
    }
  }
  return out;
}

export default {
  id: "skill-edit-guard",
  async setup(ctx) {
    const root = HOME() + "\\.agents\\skills";
    await ctx.tool.hook("execute.before", (event) => {
      const tool = String(event.tool);
      const input = event.input || {};
      if (MUTATOR_TOOLS.has(tool)) {
        for (const t of targetPaths(input)) {
          if (norm(t).startsWith(root + "\\")) throw new Error(MESSAGE);
        }
        return;
      }
      if (tool === "bash" || tool === "shell") {
        const cmd = String(input.command || "");
        // Judge each statement on its own: a read of the skills tree plus an
        // unrelated delete elsewhere is not a mutation of the skills tree.
        for (const part of cmd.split(/[;|&]+/)) {
          if (norm(part).includes(".agents\\skills") && (SHELL_MUTATION.test(part) || part.includes(">"))) {
            throw new Error(MESSAGE);
          }
        }
      }
    });
  },
};
