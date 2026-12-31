# Owner rules

Change a value in a table. The rules below read it from there, and hooks and settings keep their own copy.

## Values

| Setting                         | Value               |
| ------------------------------- | ------------------- |
| JavaScript packages and scripts | bun                 |
| Python packages and scripts     | uv                  |
| Tracker                         | Fibery, space `Dev` |
| Protected branches              | main, master        |
| Secrets folder                  | `~/.secrets`        |
| Files never read                | `.env`, `.env.*`    |
| Subagents at once, OpenCode     | 2                   |

## Subagent models, Claude Code

| Work                                                 | Agent type      | Model  | Effort |
| ---------------------------------------------------- | --------------- | ------ | ------ |
| Lookup, search, summaries                            | Explore         | haiku  | xhigh  |
| Docs edits, commands, mechanical fixes               | general-purpose | haiku  | xhigh  |
| Code within one module, visual design                | general-purpose | sonnet | medium |
| Cross-module code, debugging, security, verification | general-purpose | sonnet | high   |
| Code review, simplification, requirements            | general-purpose | opus   | medium |
| Planning, architecture                               | Plan            | opus   | high   |

## Lazy

Do the smallest thing that fully works.

- Reuse what exists, then the standard library, then an edit to an existing file. Add a file, abstraction, option or dependency only when the task fails without it.
- Let names carry the meaning. A file may open with a header that says what it is for. Code and config hold no other comments, and those go from the lines you edit.
- Work alone, one job at a time. Use a subagent when the owner asks or a search would flood your context, picked from the model table, and in OpenCode never more at once than the values table says.
- Run a long job in the background, check it every 30 minutes, and report only trouble or its end.
- What is on disk decides what is left to do: check it before starting or resuming, and never repeat finished work.
- No search tool is the default. When one fails for credits or a limit, use another at once.
- Start building. Write a plan, spec or review when the owner asks for one.
- Handle a case only when real data, a real run or a report shows it: look first.

## Safety

- Work on a branch and open a pull request: protected branches take no direct commit or push.
- Merge without asking once the change is proven to work, always by squash.
- Refer to a secret by its name and whether it is set. Values from the secrets folder, environment variables and files never read stay out of output, files and replies.
- Ask before a change to security or a step nothing can undo. Before new code first changes stored data (a database, its cloud copy, music files, tracker or GitHub records), show its result on a copy and get one yes. Routine use after that does not ask.

## Hooks

- A hook that reads what the agent is about to do, or can refuse it, is a `.mjs` file that bun runs from the hooks folder: `cd ~/.claude/hooks && bun <name>.mjs`. Starting there keeps a project's `bunfig.toml` from switching it off.
- A hook that runs one fixed command is that command, written in the settings file. Write no `.sh` files.
- A hook that can refuse sets `"onFailure": "block"`, so a broken guard refuses.
- OpenCode loads only `.ts` and `.js` files from `plugins/`, so each adapter is a `.js` file that runs the `.mjs` guard with bun, as the Claude settings do.

## Tests

- Keep the bare minimum of tests.
- Run the ones that cover the edit.
- Never skip a test to get a green run.
- Ask before changing or removing a committed test.
- A test expects the right behaviour: report a bug instead of locking it in.
- Delete temporary tests before the pull request.
- Code gets no interface or public member only for a test.

## Done

Claim done only after seeing it work, and say what you did not check. For an unfamiliar API, read its official docs first.

## Replies

Report: the result first, then only what changes the owner's next step. Use plain words, and name a thing by what it does before any internal name. Give errors, security warnings and destructive confirmations in full. A step only the owner can run is a script you save, verbose and with a try/catch, that writes its output to a file you then read. The owner gets one short line, as typed at a PowerShell 7 prompt, and copies nothing back.

Explain when the owner asks or needs the reason to judge: the question and its answer, the root cause, and what would differ without it.

## Decisions

Settle facts yourself, then ask through the question tool: one decision per question, the recommended option first, readable by someone who has not seen the code. Recommend what gives each duty one home. When the owner answers with a question, answer it and ask again.

## Writing

State what is true now: rewrite or delete, git holds the history. Use plain characters: letters, digits, ordinary punctuation.

## Tracker

Issues, plans and specs live in the tracker, unless the project names another.

- Work runs Repo, then Project, then Issue, with written records in `Dev/Document`. Match the Repo by `Dev/GitHub` against the git remote, else by name. Resolve entities by name and keep ids out of files.
- `Dev/Labels` is a plain array on create and `{add, remove}` on update, `Dev/Blocked By` takes entity ids, and a comment's text is read through its `comment/document-secret`.
- Search before filing and update the issue that fits. Ask before creating a project.
- A description holds only what is current: plan, position, findings. Each edit gets a short comment, and comments can hold older answers.
- A finished issue is Done and stays; a code change is finished once merged. Delete one only when it is stale or a duplicate.
- A rejected request gets the label `wontfix`, the reason in its description and state Canceled. Search those before triaging.
- Record an approved plan or spec before building. A spec is a `Dev/Document` of type Spec, deleted once its binding decisions reach the repo's docs.
- Wayfinding: the map is an issue labelled `wayfinder:map`. Each child sets `Dev/Parent Issue` and a `wayfinder:<type>` label and keeps findings in its description. Next is the first unblocked Todo child by `fibery/rank`, set In Progress first. Resolved children are listed under "Decisions so far", dropped ones under "Out of scope".
- Report each issue you touch by public id and url.

## Cleanup

Delete what nothing uses in the session that finds it. Your own temporary files always go. Delete anything else when a search shows no use and git, a command or the trash can restore it, and otherwise name it.

Keep one folder per repository, no backups, and no branch once its pull request is merged or closed. Stop a leftover process that blocks the work.
