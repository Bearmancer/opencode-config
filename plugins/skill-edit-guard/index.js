// Owner guard: ~/.agents/skills is read-only for OpenCode agents, by tool or by shell, also when reached
// through the ~/.claude/skills links. Changes to installed skills go to the owner.
// OpenCode loads this file from the plugins folder. The shell parser is ~/.claude/hooks/shell-statements.mjs.
//
// KNOWN LIMITS (it prevents accidents, it is not a security boundary):
//  - interpreter code (python -c, node -e, [IO.File]::Delete) and scripts.
//  - paths built from variables, globs that expand into the skills folder from above it.
//  - writers not listed here (curl -o, tar -C, unzip -d, a package manager).
//  - removing ~/.claude/skills as a whole, links and all.
//  - relative paths after OpenCode's cd tool (its experimental "machines" feature): OpenCode leaves that folder
//    out of the session it shows a plugin.

import fs from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const EDIT_TOOLS = new Set(["write", "edit", "multiedit", "patch", "apply_patch", "ast_grep_replace"]);
// every path these name is written
const WRITERS = /^(?:rm|rmdir|rd|del|erase|ri|remove-item|mv|move|move-item|mi|ren|rni|rename|rename-item|tee|tee-object|truncate|touch|shred|unlink|mkdir|md|new-item|ni|set-content|sc|add-content|ac|out-file|clear-content|clc|chmod|chown)$/;
// only the destination of these is written
const COPIERS = /^(?:cp|copy|copy-item|cpi|ln|install|rsync|robocopy|xcopy)$/;
// these name one path, and then the content
const CONTENT_WRITERS = /^(?:set-content|sc|add-content|ac|out-file)$/;
// these can take what they delete or move from the pipeline
const TAKES_PIPE = /^(?:rm|rmdir|rd|del|erase|ri|remove-item|mv|move|move-item|mi|clear-content|clc)$/;
// deleting or moving a parent of the skills folder takes the folder along
const DELETERS = /^(?:rm|rmdir|rd|del|erase|ri|remove-item)$/;
const MOVERS = /^(?:mv|move|move-item|mi|ren|rni|rename|rename-item)$/;
const CHANGE_DIR = /^(?:cd|chdir|pushd|set-location|sl|push-location)$/;
// editors that rewrite their files when given this flag
const IN_PLACE = { sed: /^-[A-Za-z]*i|^--in-place/, perl: /^-[pnlaws0-7]*i/, ruby: /^-[pnlaws0-7]*i/ };
// PowerShell's common parameters: their value is never a path
const COMMON = /^-(?:ea|wa|infa|proga|ev|wv|ov|ob|(?:error|warning|information|progress)[av]\w*|outv\w*|outb\w*|pipelinev\w*)$/i;
// what New-Item and the content cmdlets take as content or as a link target, not as a path they write
const NOT_WRITTEN = /^-(?:val|tar|it|ty|inp|enc|str|del|wid|fil(?!e)|inc|exc)\w*$/i;
// git commands that write a work tree, and the sub-commands of some that only read
const GIT_WRITES = /^(?:checkout|switch|restore|reset|clean|rm|mv|pull|merge|rebase|cherry-pick|revert|am|apply|stash|bisect|submodule|worktree|sparse-checkout|checkout-index|read-tree|clone|init)$/;
const GIT_READS = {
  stash: /^(?:list|show|create|drop|clear)$/,
  bisect: /^(?:log|view|visualize|)$/,
  submodule: /^(?:status|summary|)$/,
  worktree: /^(?:list|prune|lock|unlock|)$/,
  "sparse-checkout": /^(?:list|)$/,
};
const GIT_VALUED = /^(?:-b|-o|-c|-j|-u|--branch|--depth|--origin|--config|--jobs|--reference|--template|--upload-pack|--filter|--initial-branch|--shallow-since|--shallow-exclude|--server-option|--object-format)$/;

const MESSAGE =
  "skill-edit-guard: ~/.agents/skills is read-only material. Do not edit it directly. Hand the owner the exact file paths, line numbers and replacements (or a patch), then re-read the file after the owner says it is applied; continue only if the change is on disk.";

const slashed = (p) => p.replace(/\\/g, "/").toLowerCase().replace(/\/+$/, "");

// the path with every link in its existing part followed
function real(p) {
  try {
    return fs.realpathSync.native(p);
  } catch {
    const parent = path.dirname(p);
    return parent === p ? p : path.join(real(parent), path.basename(p));
  }
}

// built once per tool call, so each path is looked up on disk only once
function skillsTree(home) {
  const resolveIn = (base, p) =>
    path.resolve(
      base,
      String(p)
        .replace(/^local:/i, "") // OpenCode's name for a path on this PC
        .replace(/^~(?=$|[\\/])/, () => home)
        .replace(/\$\{?(?:env:)?(?:userprofile|home)\b\}?|%userprofile%/gi, () => home)
        .replace(/^\/(?:mnt\/|cygdrive\/)?([a-z])\//i, "$1:/"),
    );
  const known = new Map();
  const forms = (p) => {
    // a very long argument is too deep to look up on disk, so only its text counts
    if (!known.has(p)) known.set(p, p.length < 1000 ? [slashed(p), slashed(real(p))] : [slashed(p)]);
    return known.get(p);
  };
  const roots = forms(path.join(home, ".agents", "skills"));
  const test = (p, match) => forms(p).some((f) => roots.some((r) => match(f, r)));
  const inside = (p) => test(p, (f, r) => f === r || f.startsWith(r + "/"));
  const holds = (p) => test(p, (f, r) => r.startsWith(f + "/"));
  return { resolveIn, inside, holds };
}

// the values that can be paths: plain arguments, and what follows -Flag: or --flag=
function pathArgs(args, skip) {
  const paths = [];
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("-")) {
      for (const p of args[i].split(",")) if (p) paths.push(p);
      continue;
    }
    const [, flag = args[i], value] = args[i].match(/^(-[\w-]+)(?:[:=](.*))?$/s) ?? [];
    if (COMMON.test(flag) || skip?.test(flag)) {
      if (value === undefined) i++;
    } else if (value) paths.push(value);
  }
  return paths;
}

function writtenPaths(name, args) {
  if (!CONTENT_WRITERS.test(name)) return pathArgs(args, /^(?:new-item|ni)$/.test(name) ? NOT_WRITTEN : null);
  const i = args.findIndex((a) => /^-(?:path|literalpath|filepath|lp)(?:[:=]|$)/i.test(a));
  if (i < 0) return pathArgs(args, NOT_WRITTEN).slice(0, 1);
  return pathArgs(args.slice(i, i + (/[:=]/.test(args[i]) ? 1 : 2)));
}

function copyTargets(name, args) {
  const plain = [];
  let destination;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i].match(/^(?:-t|--target-directory|-[Dd][Ee][Ss][A-Za-z]*)(?:[:=](.*))?$/);
    if (flag) destination = flag[1] ?? args[++i];
    else if (COMMON.test(args[i]) || /^-(?:path|literalpath|filter|include|exclude)$/i.test(args[i])) i++;
    else if (args[i].startsWith("-") || (/^(?:robocopy|xcopy)$/.test(name) && /^\/[a-z]+(?::.*)?$/i.test(args[i]))) continue;
    else plain.push(args[i]);
  }
  if (name === "robocopy" && args.some((a) => /^\/mov/i.test(a))) return plain.slice(0, 2);
  destination ??= name === "robocopy" || name === "xcopy" ? plain[1] : plain.at(-1);
  return destination ? [destination] : [];
}

function gitWrites(args, cwd, tree) {
  let i = 0;
  let dir = cwd;
  while (args[i]?.startsWith("-")) {
    const option = args[i++];
    if (option === "-C") dir = tree.resolveIn(dir, args[i++] ?? ".");
    else if (/^--work-tree(?:=|$)/.test(option)) dir = tree.resolveIn(dir, option.split("=")[1] ?? args[i++] ?? ".");
    else if (option === "-c" || option === "--git-dir") i++;
  }
  const command = args[i] ?? "";
  if (!GIT_WRITES.test(command)) return false;
  const rest = args.slice(i + 1);
  const operands = [];
  for (let k = 0; k < rest.length; k++) {
    if (GIT_VALUED.test(rest[k])) k++;
    else if (!rest[k].startsWith("-")) operands.push(rest[k]);
  }
  if (GIT_READS[command]?.test(operands[0] ?? "")) return false;
  if (command === "apply" && !rest.includes("--apply") && rest.some((a) => /^--(?:check|stat|numstat|summary)$/.test(a))) return false;

  const hit = (p) => tree.inside(tree.resolveIn(dir, p));
  // clone and init write only their destination, which clone takes from the URL when none is given
  if (command === "clone") return hit(operands[1] ?? (operands[0] ?? "").split(/[\\/:]/).filter(Boolean).pop()?.replace(/\.git$/, "") ?? ".");
  if (command === "init") return hit(operands[0] ?? ".");
  if (command === "worktree") return operands.slice(1, operands[0] === "add" ? 2 : undefined).some(hit);
  return tree.inside(dir) || pathArgs(rest).some(hit);
}

// true when a statement writes into the skills tree; cd carries on to the statements after it
function writes(statements, start, tree) {
  let cwd = start;
  let previous = start;
  let folders = null; // what pushd saved
  const scopes = []; // what a subshell restores
  let pipeline = []; // the words of the current pipeline so far
  let checked = 0;
  let pipesSkills = false;
  const hit = (p) => tree.inside(tree.resolveIn(cwd, p));
  const holds = (p) => tree.holds(tree.resolveIn(cwd, p));
  const fedFromSkills = () => {
    while (!pipesSkills && checked < pipeline.length) pipesSkills = hit(pipeline[checked++]);
    return pipesSkills;
  };

  for (const statement of statements) {
    const { name, args, words, redirects, piped, xargs } = statement;
    if (name === "(") {
      scopes.push({ cwd, previous, folders });
      continue;
    }
    if (name === ")") {
      ({ cwd, previous, folders } = scopes.pop());
      continue;
    }
    if (!piped) {
      pipeline = [];
      checked = 0;
      pipesSkills = false;
    }
    if (redirects.some((r) => !/^(?:\$null|nul|\/dev\/(?:null|stdout|stderr))$/i.test(r) && hit(r))) return true;

    if (name === "popd" || name === "pop-location") {
      if (folders) {
        previous = cwd;
        cwd = folders.folder;
        folders = folders.up;
      }
    } else if (CHANGE_DIR.test(name)) {
      if (name === "pushd" || name === "push-location") folders = { folder: cwd, up: folders };
      const to = args.includes("-") ? previous : tree.resolveIn(cwd, pathArgs(args)[0] ?? "~");
      previous = cwd;
      cwd = to;
    } else if (WRITERS.test(name)) {
      const paths = writtenPaths(name, args);
      if (paths.some(hit)) return true;
      if (DELETERS.test(name) && paths.some(holds)) return true;
      if (MOVERS.test(name) && paths.slice(0, -1).some(holds)) return true;
      const fromPipe = xargs || !paths.length || args.some((a) => /^\$(?:_|psitem)\b/i.test(a));
      if (TAKES_PIPE.test(name) && fromPipe && fedFromSkills()) return true;
    } else if (COPIERS.test(name)) {
      if (copyTargets(name, args).some(hit)) return true;
    } else if (Object.hasOwn(IN_PLACE, name)) {
      if (args.some((a) => IN_PLACE[name].test(a)) && pathArgs(args).some(hit)) return true;
    } else if (name === "dd") {
      if (args.some((a) => a.startsWith("of=") && hit(a.slice(3)))) return true;
    } else if (name === "find") {
      const k = args.findIndex((a) => /^[-(!]/.test(a));
      const roots = args.slice(0, k < 0 ? args.length : k);
      const changes = args.some((a, i) => {
        if (a === "-delete") return true;
        if (!/^-(?:exec|execdir|ok|okdir)$/.test(a)) return false;
        const program = args[i + 1] ?? "";
        return WRITERS.test(program) || (Object.hasOwn(IN_PLACE, program) && args.slice(i + 2).some((b) => IN_PLACE[program].test(b)));
      });
      if (changes && (roots.length ? roots : ["."]).some(hit)) return true;
    } else if (name === "git") {
      if (gitWrites(args, cwd, tree)) return true;
    }
    for (const word of words) pipeline.push(word);
  }
  return false;
}

export default {
  id: "skill-edit-guard",
  async setup(ctx) {
    const home = homedir();
    let statements;
    try {
      ({ statements } = await import(pathToFileURL(path.join(home, ".claude/hooks/shell-statements.mjs")).href));
    } catch (error) {
      statements = () => {
        throw error;
      };
    }

    await ctx.tool.hook("execute.before", async (event) => {
      const tool = String(event.tool);
      const shell = tool === "bash" || tool === "shell";
      if (!shell && !EDIT_TOOLS.has(tool)) return;
      const input = event.input || {};
      const session = await ctx.session.get({ sessionID: event.sessionID }).catch(() => null);
      const directory = session?.location?.directory ?? ctx.location.directory;
      const tree = skillsTree(home);

      if (tool === "ast_grep_replace") {
        // it rewrites files only with dryRun off, under its paths or else the whole session folder
        if (String(input.dryRun) !== "false") return;
        for (const target of input.paths?.length ? input.paths : ["."]) {
          const p = tree.resolveIn(directory, target);
          if (tree.inside(p) || tree.holds(p)) throw new Error(MESSAGE);
        }
        return;
      }
      if (!shell) {
        const patched = String(input.patchText ?? "").matchAll(/^\s*\*\*\* (?:(?:Add|Update|Delete) File|Move to): *(.+?)\s*$/gm);
        const targets = [input.path, ...[...patched].map((m) => m[1])].filter(Boolean);
        if (targets.some((t) => tree.inside(tree.resolveIn(directory, t)))) throw new Error(MESSAGE);
        return;
      }

      const command = String(input.command || "");
      const start = input.workdir ? tree.resolveIn(directory, input.workdir) : directory;
      let found;
      try {
        // read in both shell dialects: either one finding a write blocks
        found = [false, true].some((ps) => writes(statements(command, ps), start, tree));
      } catch (error) {
        if (!/\.agents|skills/i.test(command + " " + start)) return;
        throw new Error(`skill-edit-guard could not check this command (${error.message}) and it mentions the skills folder, so it is blocked.`);
      }
      if (found) throw new Error(MESSAGE);
    });
  },
};
