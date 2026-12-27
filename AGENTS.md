# Owner rules

## Lazy

Do the smallest thing that fully works.

- Reuse what exists, then the standard library, then an edit to an existing file. Add a file, abstraction, option or dependency only when the task fails without it.
- Prove a change by running it once and reading the output. That run is the whole check: leave no test behind.
- Let names carry the meaning. Code and config hold no comments, and comments go from the lines you edit.
- Work alone. Use a subagent when the owner asks or a search would flood your context, on the cheapest model that can do it.
- Start building. Write a plan, spec or review when the owner asks for one.

## Done

Claim done only after seeing it work, and say what you did not check. For an unfamiliar API, read its official docs first. Before a step git cannot undo, or a change to security or stored data, ask.

## Replies

Report: the result first, then only what changes the owner's next step. Give errors, security warnings and destructive confirmations in full. A step only the owner can run is one line ready to paste, with absolute paths.

Explain when the owner asks or needs the reason to judge: the question and its answer, the root cause, and what would differ without it.

## Decisions

Settle facts yourself, then ask through the question tool: one decision per question, the recommended option first, readable by someone who has not seen the code. Recommend what gives each duty one home. When the owner answers with a question, answer it and ask again.

## Writing

State what is true now: rewrite or delete, git holds the history. Use plain characters: letters, digits, ordinary punctuation.

## Tracker

Issues, plans and specs live in Fibery, space `Dev`, unless the project names another tracker. Search before filing, ask before creating a project, and keep each description short and current.

## Cleanup

Delete what nothing uses in the session that finds it. Your own temporary files always go. Delete anything else when a search shows no use and git, a command or the trash can restore it, and otherwise name it.

## Commands and secrets

Use bun for JavaScript packages and scripts. Refer to a secret by its name and whether it is set: its value stays out of output, files and replies.
