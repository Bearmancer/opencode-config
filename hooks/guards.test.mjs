// Cases for the guard plugins. hooks/pre-commit runs them; by hand: bun hooks/guards.test.mjs
// Every command and path is only a string handed to a hook; nothing here runs one.
// hooks/ is not a folder OpenCode loads plugins from.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import prGuard from "../plugins/pr-guard/index.js";
import repoBan from "../plugins/gh-repo-ban/index.js";
import secretGuard from "../plugins/secret-guard/index.js";
import skillGuard from "../plugins/skill-edit-guard/index.js";

// Git sets GIT_DIR and more while it runs a commit hook. Left in place, they would point the throwaway repo's git at
// the real one.
for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name];

let bad = 0;
let count = 0;

// Registers a plugin on a stub context and returns "allow" or the block message for one call. listSkills stands for
// OpenCode's list of the skills it has loaded.
async function load(plugin, directory = "C:/x", listSkills = async () => []) {
  let hook;
  await plugin.setup({
    location: { directory },
    session: { get: async () => ({ location: { directory } }) },
    skill: { list: async () => ({ location: { directory }, data: await listSkills() }) },
    tool: { hook: async (_name, fn) => (hook = fn) },
  });
  return async (tool, input) => {
    try {
      await hook({ tool, input, sessionID: "s" });
      return "allow";
    } catch (error) {
      return "deny " + error.message;
    }
  };
}

async function check(call, want, tool, input, needle) {
  count++;
  const got = await call(tool, input);
  if (got.split(" ")[0] !== want || (needle && !got.includes(needle))) {
    bad++;
    console.log(`FAIL want ${want} ${needle ?? ""}: ${tool} ${JSON.stringify(input)} -> ${got.slice(0, 200)}`);
  }
}

const shell = (command, extra) => ["shell", { command, ...extra }];

// Bun reads the home folder once, at startup, so the fake-home cases run in a child that starts with one.
const fake = process.env.GUARDS_FAKE_HOME;

if (!fake) {
  // ---------- gh-repo-ban ----------
  {
    const call = await load(repoBan);
    await check(call, "deny", ...shell("gh repo delete o/r"), "gh-repo-ban");
    await check(call, "deny", "bash", { command: "gh api -X DELETE repos/o/r" });
    await check(call, "deny", ...shell("gh api `\n -X DELETE repos/o/r"));
    await check(call, "deny", ...shell("gh api \\\n -X DELETE repos/o/r"));
    await check(call, "allow", ...shell("gh repo view o/r"));
    await check(call, "allow", "read", { path: "gh repo delete" });
  }

  // ---------- secret-guard adapter ----------
  {
    delete process.env.SHELL;
    const home = os.homedir().replace(/\\/g, "/");
    const call = await load(secretGuard);
    await check(call, "deny", ...shell("gci env:"), "do not print secret values");
    await check(call, "deny", ...shell("Get-Content ~/.secrets/guard-test-none.env"));
    await check(call, "deny", "read", { path: "~/.secrets/guard-test-none.env" });
    await check(call, "deny", "grep", { pattern: "x", path: "~/.secrets" });
    await check(call, "allow", "grep", { pattern: "x", path: "C:/x" });
    await check(call, "allow", "read", { path: "notes.txt" });
    await check(call, "allow", ...shell("git status"));
    await check(call, "allow", "write", { path: "~/.secrets/a", content: "x" });
    // PowerShell locals are not env vars; in Bash the same name is one
    await check(call, "allow", ...shell("echo $token"));
    process.env.SHELL = "C:\\Program Files\\Git\\usr\\bin\\bash.exe";
    await check(call, "deny", ...shell("echo $GITHUB_TOKEN"));
    delete process.env.SHELL;
    // grep with no path searches the session directory: home is an ancestor of the secrets dir
    const atHome = await load(secretGuard, home);
    await check(atHome, "deny", "grep", { pattern: "x" });
    await check(atHome, "deny", "read", { path: ".secrets/guard-test-none.env" });
    const project = await load(secretGuard, home + "/proj");
    await check(project, "deny", "read", { path: "../.secrets/guard-test-none.env" });
    await check(call, "deny", ...shell("cat .secrets/guard-test-none.env", { workdir: "sub" }));
    // OpenCode's own paths may carry a local: prefix
    await check(call, "deny", "read", { path: "local:~/.secrets/guard-test-none.env" });
    await check(call, "deny", "grep", { pattern: "x", path: "local:~/.secrets" });
    // decide() throwing: fail closed only for calls that mention the secrets dir or the environment
    await check(call, "deny", "shell", { command: ["env"] }, "could not check");
    await check(call, "allow", "shell", { command: [1] });
  }

  // ---------- pr-guard adapter, on a throwaway repo; the rule has its own cases in ~/.claude/hooks ----------
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guards-pr-"));
    try {
      const git = (...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.hooksPath=", ...args], { stdio: "pipe" });
      git("init", "-q", "-b", "main");
      git("commit", "-q", "--allow-empty", "-m", "init");
      git("update-ref", "refs/remotes/origin/main", "HEAD");
      const D = dir.replace(/\\/g, "/");
      const on = await load(prGuard, dir);
      const off = await load(prGuard, os.tmpdir());
      const patch = { patchText: "*** Begin Patch\n*** Update File: a.txt\n*** End Patch" };
      await check(on, "deny", "write", { path: "a.txt", content: "x" }, "pull request");
      await check(on, "deny", "edit", { path: "local:" + D + "/a.txt" }, "pull request");
      await check(on, "deny", "apply_patch", patch, "pull request");
      await check(on, "deny", ...shell("git commit -m x"), "pull request");
      await check(on, "deny", "bash", { command: "echo x > a.txt" }, "pull request");
      await check(off, "deny", ...shell("git commit -m x", { workdir: D }), "pull request");
      await check(off, "allow", ...shell("git commit -m x"));
      // Git Bash's spelling of a folder, and commands read in the shell that runs them
      await check(off, "deny", ...shell("git commit -m x", { workdir: D.replace(/^([a-z]):/i, "/$1") }), "pull request");
      await check(on, "allow", ...shell("cd " + os.tmpdir() + "; git commit -m x"));
      process.env.SHELL = "C:\\Program Files\\Git\\usr\\bin\\bash.exe";
      await check(on, "allow", ...shell('gh pr create --body "say \\"a > b\\" now"'));
      await check(on, "deny", ...shell("git commit -m x"), "pull request");
      delete process.env.SHELL;
      await check(on, "allow", "read", { path: "a.txt" });
      git("switch", "-q", "-c", "feat");
      await check(on, "allow", "write", { path: "a.txt", content: "x" });
      await check(on, "allow", ...shell("git commit -m x"));
      await check(on, "deny", ...shell("git push origin HEAD:main"), "pull request");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guards-"));
  try {
    const env = { ...process.env, HOME: dir, USERPROFILE: dir, GUARDS_FAKE_HOME: dir, GUARDS_REAL_HOME: process.env.USERPROFILE };
    if (spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env, stdio: "inherit" }).status !== 0) bad++;
  } finally {
    // remove the junction first so the recursive delete never follows it
    try { fs.rmdirSync(path.join(dir, ".claude/skills/a")); } catch {}
    fs.rmSync(dir, { recursive: true, force: true });
  }
} else {
  // secret-guard adapter and skill guard under a fake home
  const realParser = new URL(`file:///${process.env.GUARDS_REAL_HOME.replace(/\\/g, "/")}/.claude/hooks/shell-statements.mjs`);
  const F = fake.replace(/\\/g, "/");

  // the guard file is missing here
  const unloaded = await load(secretGuard);
  await check(unloaded, "deny", ...shell("cat ~/.secrets/a"), "could not check");
  await check(unloaded, "deny", "read", { path: "C:/x/.secrets/a" }, "could not check");
  await check(unloaded, "deny", ...shell("printenv"), "could not check");
  await check(unloaded, "allow", ...shell("git status"));
  await check(unloaded, "allow", "read", { path: "notes.txt" });

  const unruled = await load(repoBan);
  await check(unruled, "deny", ...shell("gh repo delete o/r"), "could not run");
  await check(unruled, "allow", ...shell("git status"));

  const unguarded = await load(prGuard);
  await check(unguarded, "deny", "write", { path: "a.txt" }, "could not check");
  await check(unguarded, "deny", ...shell("git commit -m x"), "could not check");
  await check(unguarded, "allow", ...shell("ls"));

  const noParser = await load(skillGuard);
  await check(noParser, "deny", ...shell("rm ~/.agents/skills/a/SKILL.md"), "could not check");
  await check(noParser, "allow", ...shell("git status"));
  await check(noParser, "deny", "write", { path: "~/.agents/skills/a/x" });

  // fixture: a skill, a junction to it from .claude/skills, and the shell parser where the plugin looks
  fs.mkdirSync(path.join(fake, ".agents/skills/a"), { recursive: true });
  fs.mkdirSync(path.join(fake, ".claude/skills/own"), { recursive: true });
  fs.mkdirSync(path.join(fake, ".claude/hooks"), { recursive: true });
  fs.symlinkSync(path.join(fake, ".agents/skills/a"), path.join(fake, ".claude/skills/a"), "junction");
  fs.writeFileSync(path.join(fake, ".claude/hooks/shell-statements.mjs"), `export * from ${JSON.stringify(realParser.href)};\n`);

  const call = await load(skillGuard, F + "/proj");
  const S = F + "/.agents/skills";
  const W = S.replace(/\//g, "\\");
  const patch = (p) => ({ patchText: `*** Begin Patch\n*** Update File: ${p}\n@@\n-a\n+b\n*** End Patch` });

  for (const p of [
    `${S}/a/SKILL.md`, `${W}\\a\\SKILL.md`, "~/.agents/skills/a/x", "$HOME/.agents/skills/a/x",
    "$env:USERPROFILE\\.agents\\skills\\a\\x", "%USERPROFILE%\\.agents\\skills\\a\\x",
    "/" + S[0].toLowerCase() + S.slice(2), "../.agents/skills/a/x", "~/.claude/skills/a/SKILL.md", `${F}/.claude/skills/a/new.md`,
  ]) {
    await check(call, "deny", "write", { path: p, content: "x" }, "skill-edit-guard");
  }
  await check(call, "deny", "edit", { path: `${S}/a/SKILL.md`, oldString: "a", newString: "b" });
  for (const tool of ["patch", "apply_patch"]) {
    await check(call, "deny", tool, patch("~/.agents/skills/a/SKILL.md"));
    await check(call, "deny", tool, patch("../.agents/skills/a/SKILL.md"));
    await check(call, "deny", tool, { patchText: "*** Begin Patch\r\n*** Add File: ~/.claude/skills/a/n\r\n+x\r\n*** End Patch" });
    await check(call, "deny", tool, { patchText: "*** Begin Patch\n*** Update File: ok.txt\n*** Move to: ~/.agents/skills/a/n\n*** End Patch" });
    await check(call, "allow", tool, patch("ok.txt"));
  }
  await check(call, "allow", "write", { path: "ok.txt", content: "~/.agents/skills" });
  await check(call, "allow", "write", { path: "~/.claude/skills/own/SKILL.md", content: "x" });
  await check(call, "allow", "read", { path: `${S}/a/SKILL.md` });
  await check(call, "allow", "grep", { pattern: "a => b", path: S });

  const deny = [
    "rm ~/.agents/skills/a/SKILL.md",
    "rm -rf ~/.agents/skills",
    "rm -rf ~/.agents",
    "rm -rf ~/.claude/skills/a",
    "mv ~/.agents/skills/a/SKILL.md /tmp/x",
    "mv x ~/.agents/skills/a/",
    "cat x | tee ~/.agents/skills/a/n",
    "sed -i 's/a/b/' ~/.agents/skills/a/SKILL.md",
    "sed -E --in-place=.bak 's/a/b/' ~/.agents/skills/a/SKILL.md",
    `Remove-Item -Recurse -Force "${W}\\a"`,
    `Remove-Item -Path:${S}/a`,
    "Remove-Item x, $env:USERPROFILE\\.agents\\skills\\a\\y",
    "Set-Content -Path $HOME\\.agents\\skills\\a\\n -Value x",
    "New-Item -ItemType File ~/.agents/skills/a/n",
    "echo hi\nrm ~/.agents/skills/a/n",
    "ls && rm ~/.agents/skills/a/n",
    "cd ~/.agents/skills && rm -rf a",
    "cd ~/.claude/skills/a\nsed -i s/a/b/ SKILL.md",
    "Set-Location -Path ~/.agents/skills/a; Remove-Item SKILL.md",
    "pushd ~/.agents/skills; echo x > n",
    "find ~/.agents/skills -name '*.bak' -delete",
    "find ~/.agents/skills -type f -exec rm {} +",
    "find ~/.agents/skills -name x | xargs rm",
    "Get-ChildItem ~/.agents/skills/a | Remove-Item -Force",
    "'~/.agents/skills/a/n' | Remove-Item",
    "gci ~/.agents/skills | ForEach-Object { Remove-Item $_.FullName }",
    "echo x > ~/.agents/skills/a/n",
    "echo x >> \"$HOME/.agents/skills/a/n\"",
    "cp x ~/.agents/skills/a/n",
    "cp -t ~/.agents/skills/a x y",
    "Copy-Item x -Destination ~/.agents/skills/a",
    "Copy-Item -Destination ~/.agents/skills/a x",
    "robocopy x $env:USERPROFILE\\.agents\\skills\\a /E",
    "git -C ~/.agents/skills checkout .",
    "cd ~/.agents/skills; git reset --hard",
    "git restore ~/.agents/skills/a/SKILL.md",
    "git -C ~/.claude/skills/a clean -fd",
    "bash -c 'rm ~/.agents/skills/a/n'",
    "pwsh -Command \"Remove-Item ~/.agents/skills/a/n\"",
    "gci ~/.agents/skills | %{ Remove-Item $_ }",
    "Copy-Item x ~/.agents/skills/a -ErrorAction Stop",
    "Copy-Item x ~/.agents/skills/a -ea SilentlyContinue",
    "Copy-Item ~/.agents/skills/a/n -Path out.txt",
    "git -C ~/.agents/skills pull",
    "git -C ~/.agents/skills apply fix.patch",
    "git -C ~/.agents/skills stash",
    "cd ~/.agents/skills && git stash pop",
    "git -C ~/.agents/skills merge main",
    "git -C ~/.agents/skills switch main",
    "git -C ~/.agents/skills worktree add w",
    "git -C ~/.agents/skills submodule update --init",
    "git clone https://github.com/o/r ~/.agents/skills/new",
    "git clone --depth 1 https://github.com/o/r.git ~/.agents/skills/new",
    "cd ~/.agents/skills && git clone https://github.com/o/r.git",
    "git init ~/.agents/skills/new",
    "git --work-tree ~/.agents/skills checkout .",
    "cd ~/.agents/skills; git -c core.x=y reset --hard",
    "perl -pi -e 's/a/b/' ~/.agents/skills/a/SKILL.md",
    "ruby -i -pe 'sub(/a/, \"b\")' ~/.agents/skills/a/SKILL.md",
    "find ~/.agents/skills -name x | xargs -I {} rm {}",
    "dd if=x of=$HOME/.agents/skills/a/n",
    "Remove-Item x,~/.agents/skills/a/n",
    "robocopy ~/.agents/skills/a out /MOV",
    "mv ~/.agents out",
    "find . -exec cp {} ~/.agents/skills/a \\;",
    "rm $(cat list) ~/.agents/skills/a/n",
    "(gci ~/.agents/skills) | Remove-Item",
    "cd ~/.agents/skills; (cd ~); rm n",
    "pushd ~/.agents/skills; pushd ~; popd; rm n",
    "cd ~/.agents/skills; cd ~; cd -; rm n",
    "rm ~/.agents/ski\\lls/a/n",
    "echo \\\"; rm ~/.agents/skills/a/n",
    "Set-Content -Path ~/.agents/skills/a/n -Value y",
    "Add-Content ~/.agents/skills/a/n text",
    "Out-File -Encoding utf8 ~/.agents/skills/a/n",
    "New-Item -ItemType Junction -Path ~/.agents/skills/a/j -Target ./t",
    "New-Item -Path ~/.agents/skills/a -Name n",
    "echo 'rm ~/.agents/skills/a/n' | bash",
    "xcopy /E /I x ~/.agents/skills/a",
    "find ~/.agents/skills -exec sed -i s/a/b/ {} \\;",
    "cd ~/.agents/skills; find -delete",
    "echo \"~/.agents/skills/a/n\nx\" | xargs rm",
    "rm ~/.agents/skills/a/" + "n".repeat(2000),
  ];
  const allow = [
    "gci ~/.agents/skills | %{ $_.Name }",
    "cd ~/.agents/skills/a && ls 2>&1",
    "cd ~/.agents/skills; Remove-Item ~/out.txt -ErrorAction SilentlyContinue",
    "cd ~/.agents/skills; git init ~/scratch",
    "git -C ~/.agents/skills worktree add ~/wt",
    "ls ~/.agents/skills; echo out.txt | xargs rm",
    "mv out.txt ~",
    // too long to be on disk, and too deep to look up there
    "rm " + "a/".repeat(50_000) + "skills.txt",
    "git -C ~/.agents/skills log",
    "git -C ~/.agents/skills stash list",
    "git -C ~/.agents/skills worktree list",
    "git -C ~/.agents/skills submodule status",
    "git -C ~/.agents/skills apply --check fix.patch",
    "git clone ~/.agents/skills/a out",
    "git pull origin main",
    "perl -ne 'print' ~/.agents/skills/a/SKILL.md",
    "perl -Mstrict -e 1 ~/.agents/skills/a/SKILL.md",
    "cd ~/.agents/skills; popd; cd ~; rm out.txt",
    "pushd ~/.agents/skills; ls; popd; rm out.txt",
    "Push-Location ~/.agents/skills; Get-ChildItem; Pop-Location; Remove-Item out.txt",
    "(cd ~/.agents/skills && ls) && rm out.txt",
    "bash -c 'cd ~/.agents/skills'; rm out.txt",
    "cd ~/.agents/skills; cd -; rm out.txt",
    "cp -iv ~/.agents/skills/a/SKILL.md out",
    "New-Item -ItemType Junction -Path ./a -Target ~/.agents/skills/a",
    "New-Item -ItemType SymbolicLink -Path ./a -Value ~/.agents/skills/a",
    "Add-Content notes.md \"~/.agents/skills/a/SKILL.md\"",
    "Set-Content -Path notes.md -Value ~/.agents/skills/a",
    "Set-Content -Path notes.md ~/.agents/skills/a",
    "cat ~/.agents/skills/a/SKILL.md",
    "ls -la ~/.agents/skills 2>/dev/null",
    "ls ~/.agents/skills 2>&1",
    "Get-ChildItem ~/.agents/skills 2>$null",
    "grep -r 'a => b' ~/.agents/skills",
    "rg \"x > y\" ~/.agents/skills",
    "cat ~/.agents/skills/a/SKILL.md > out.txt",
    "cat ~/.agents/skills/a/SKILL.md | tee out.txt",
    "cp ~/.agents/skills/a/SKILL.md .",
    "Copy-Item ~/.agents/skills/a/SKILL.md -Destination out.md",
    "sed -n 1p ~/.agents/skills/a/SKILL.md",
    "find ~/.agents/skills -name '*.md'",
    "ls ~/.agents/skills; rm out.txt",
    "ls ~/.agents/skills\nrm out.txt",
    "cd ~/.agents/skills && ls && cd ~ && rm out.txt",
    "cd ~/.agents/skills/a && cat SKILL.md 2>/dev/null",
    "cd ~/.agents/skills && Get-Item a 2>$null",
    "git -C ~/.agents/skills status",
    "git checkout main",
    "rm ~/.claude/skills/own/x",
    "git commit -m 'rm ~/.agents/skills'",
  ];
  for (const c of deny) await check(call, "deny", ...shell(c), "skill-edit-guard");
  for (const c of allow) await check(call, "allow", ...shell(c));
  await check(call, "deny", ...shell("rm SKILL.md", { workdir: S + "/a" }));
  await check(call, "deny", ...shell("git clean -fd", { workdir: "../.agents/skills" }));
  await check(call, "deny", "bash", { command: "rm ~/.agents/skills/a/n" });
  await check(call, "deny", "write", { path: "local:~/.agents/skills/a/n", content: "x" });
  await check(call, "deny", ...shell("rm n", { workdir: "local:~/.agents/skills/a" }));

  // many statements must not resolve the skills folder many times over
  const from = performance.now();
  await check(call, "allow", ...shell("rm x; ".repeat(800)));
  await check(call, "allow", ...shell("a | ".repeat(50_000)));
  await check(call, "allow", ...shell("echo x | rm; ".repeat(15_000)));
  if (process.env.TIMINGS) console.log(Math.round(performance.now() - from) + " ms for three large commands");
  count++;
  if (performance.now() - from > 6000) { bad++; console.log("FAIL slow skill guard: " + Math.round(performance.now() - from) + " ms"); }

  // the bearmancer plugin, wherever OpenCode put it: its folder is protected, and moves with an update
  const plugin = (root) => {
    fs.mkdirSync(path.join(fake, root, "skills/b"), { recursive: true });
    fs.writeFileSync(path.join(fake, root, "package.json"), '{ "name": "bearmancer" }');
    return { id: "b", path: path.join(fake, root, "skills/b/SKILL.md") };
  };
  // skills that are not the plugin's: a project's own, one from ~/.claude/skills, and one of OpenCode's, not on disk
  fs.mkdirSync(path.join(fake, "proj/.opencode/skills/p"), { recursive: true });
  fs.writeFileSync(path.join(fake, "proj/package.json"), '{ "name": "bearmancer" }');
  const others = [
    { id: "p", path: path.join(fake, "proj/.opencode/skills/p/SKILL.md") },
    { id: "own", path: path.join(fake, ".claude/skills/own/SKILL.md") },
    { id: "opencode", path: "skill://opencode/SKILL.md" },
  ];
  let loaded;
  const guarded = await load(skillGuard, F + "/proj", async () => loaded);
  const [first, second] = ["store/1/bearmancer", "other place/2"];
  const places = [[first, plugin(first)], [second, plugin(second)]];
  for (const [root, skill] of places) {
    loaded = [...others, skill];
    const other = root === first ? second : first;
    const P = `${F}/${root}/skills`;
    await check(guarded, "deny", "write", { path: `${P}/b/SKILL.md`, content: "x" }, "skill-edit-guard");
    await check(guarded, "deny", "edit", { path: `../${root}/skills/b/scripts/new.py` }, "skill-edit-guard");
    await check(guarded, "deny", "apply_patch", patch(`~/${root}/skills/c/SKILL.md`), "skill-edit-guard");
    await check(guarded, "deny", ...shell(`rm "${P}/b/SKILL.md"`), "read-only");
    await check(guarded, "deny", ...shell(`rm -rf "${F}/${root}"`), "read-only");
    await check(guarded, "deny", ...shell(`rm "${F}/${root}/package.json"`), "read-only");
    await check(guarded, "deny", "write", { path: `${F}/${root}/package.json`, content: "{}" }, "skill-edit-guard");
    await check(guarded, "deny", ...shell("sed -i s/a/b/ SKILL.md", { workdir: `${P}/b` }), "read-only");
    await check(guarded, "allow", ...shell(`cat "${P}/b/SKILL.md"`));
    await check(guarded, "allow", "write", { path: `~/${other}/skills/b/SKILL.md`, content: "x" });
    await check(guarded, "deny", "write", { path: `${S}/a/SKILL.md`, content: "x" }, "skill-edit-guard");
    await check(guarded, "allow", "write", { path: ".opencode/skills/p/SKILL.md", content: "x" });
    await check(guarded, "allow", "write", { path: "skills/n/SKILL.md", content: "x" });
    await check(guarded, "allow", "write", { path: "~/.claude/skills/own/SKILL.md", content: "x" });
  }

  // OpenCode gives no list: only calls that mention skills are blocked
  const unlisted = await load(skillGuard, F + "/proj", async () => { throw new Error("no list"); });
  await check(unlisted, "deny", "write", { path: "../store/1/bearmancer/skills/b/SKILL.md" }, "could not check");
  await check(unlisted, "deny", ...shell("rm ../store/1/bearmancer/skills/b/SKILL.md"), "could not check");
  await check(unlisted, "allow", "write", { path: "ok.txt" });
  await check(unlisted, "allow", ...shell("rm out.txt"));

  const inside = await load(skillGuard, S + "/a");
  await check(inside, "deny", "write", { path: "n", content: "x" });
  await check(inside, "deny", ...shell("rm SKILL.md"));
  await check(inside, "allow", ...shell("cat SKILL.md"));
}

console.log(`guards${fake ? " (fake home)" : ""}: ${count} cases, ${bad} failures`);
process.exit(bad ? 1 : 0);
