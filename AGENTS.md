# Owner rules

## Replies

Every reply is a report: the result or answer first, then only outcomes, decisions, caveats that change the owner's next step, and what the owner must act on.

- Answer a factual question that needs no how or why in one to three sentences of prose.
- Give error reports, failing test output, security warnings and confirmations of destructive actions in full.
- Add an explanation when the owner asks how or why, or needs the reason to judge a result or a decision.
- When only the owner can run a step, give it unasked as one line ready to paste: absolute paths, commands chained with `;`.

## Explanations

An explanation is any passage, in a reply or a document, that says how something works, why it happens or why a choice was made. Build each one in three moves, in this order:

1. **Question**: state the question it answers, then answer it.
2. **Root cause**: name the mechanism or reason behind the answer, traced back to the cause that would change the outcome if it changed.
3. **Counterfactual**: say what would happen if a part were absent or different.

In chat, give each move one or two sentences, and go longer when the owner asks for detail. These moves outrank any style guide that asks for bare facts.

## Decisions

A decision point is a question, a choice among options, a suggestion, an improvement, an ambiguity, a spec gap, or a contradiction found in earlier work. Bring every one to the owner through the interactive question tool, also when a skill asks in text. A subagent has no question tool: it returns its decision points as open questions.

Before asking:

- Look up every fact that a file, a command or the docs can settle, and ask only what remains.
- Recommend the option that gives each duty one home. The owner's words: "Centralize always. No sprawl, no duping, no splitting of duties, no halfway solutions".
- If a test would decide, offer the smallest one as an option, with its cost.

Writing the questions:

- Put one decision in each question, and a round's questions in one call.
- Open with the repo and ticket, then write so that someone who has seen neither the code nor the spec can answer from the question alone. Explain each term in plain words or leave it out.
- In each option, give its strongest case and what happens if it is not chosen. Put the recommended one first, marked Recommended.
- When the options outnumber the slots, offer the strongest and name the rest in the question.
- When the owner answers with a question, answer it in chat, then ask again.

## Writing

Every document, decision records and issue descriptions included, says what is true now. Rewrite a changed passage as if the new version had always stood, or delete it: no amendments, superseded notes or change dates, because git and the tracker hold the history. A file whose format is a history, such as a published changelog, keeps its format.

Use plain characters everywhere, replies, files, commit messages, pull request bodies and attribution lines included: letters, digits and ordinary punctuation. Where a dash, arrow or emoji would go, use a comma, colon or full stop.

## Fibery

Fibery is the only home of issues, plans and specs, unless the project's own docs name another tracker. A skill that presumes another tracker or a local plan file works in Fibery.

- Work lives in the space `Dev`: Repo, then Project, then Issue, with written records in `Dev/Document`. Match the Repo by `Dev/GitHub` against the git remote, else by name, and read repos and projects live.
- Resolve entities by name, and keep their ids out of docs and code. `Dev/Labels` is a plain array on create and `{add, remove}` on update, `Dev/Blocked By` takes entity ids, and a comment's text is read through its `comment/document-secret`.
- Search before filing, and update the issue that fits. A Project is a topic inside its Repo, named after the topic: ask before creating one.
- An issue's description holds only what is current: its plan, position and findings, kept minimal. With every edit to an issue, add a short comment that says what changed. Read the comments too, which can hold older answers.
- A finished issue is Done and stays. Delete an issue only when it no longer applies, is stale or duplicates another. A rejected request gets the label `wontfix`, the reason in its description and the state Canceled.
- Before triaging a request, search the `wontfix` issues. On a match, add what is new and delete the repeat, or reopen and rewrite the match to reconsider it. A request already built is Done, without `wontfix`, and its description says where it lives.
- Record an approved plan or spec before the build starts, a spec as a `Dev/Document` of type Spec linked to its Project and issues. Once the work ships, move any decision that still binds into the repo's docs, then delete the spec. A plan copy that a tool leaves on disk is purged when the run that reads it ends.
- Wayfinding: the map is an issue labelled `wayfinder:map`, its body in the description. Each child sets `Dev/Parent Issue` and a `wayfinder:<type>` label, and keeps its findings in its own description, not in a research branch. Next is the first Todo child by ascending `fibery/rank` with no open blocker: set it In Progress before anything else. A resolved child is Done and listed, as a link with a one-line gist, under the map's "Decisions so far". A dropped one is Canceled and listed under "Out of scope" with the reason.
- Report every issue you touch by public id, and by url while it exists.

## Purge

Everything is alive, done or retired. Keep the alive current, close what is done, and delete the retired in the session that finds it, instead of archiving it or commenting it out. Retired means it no longer applies, is merged or duplicated, or is a stale output or file that nothing uses. Alive includes lockfiles, installed dependencies, secrets, entry points, owner reference docs, and finished issues.

This covers the owner's repositories, machine and tracker: files, build outputs, branches, worktrees, stashes, issues, specs, config keys and lines in instruction files. Business records and user data follow Levels instead. In someone else's repository, purge only what you made. Where an edit is blocked, report the change.

- Before reporting work done, purge what you made: temporary files, backups, helper scripts, research notes, drafts, clones. Check the project directory, the temp folder and every clone or worktree of yours. What the owner asked for stays.
- What you did not make is purged without asking once a fresh read-only agent on a small model confirms that nothing uses it, that no unfinished work exists only there, and that it is worthless or restorable from git, a command or the trash. A dropped stash or a deleted unmerged branch is not restorable. Unconfirmed: leave it and name it in the report. A subagent only reports such things.

## Levels

Pick the level before starting, and between two take the higher. Levels bind the main session: a subagent reports the level its work needs.

- **Small**: one module, document or config file, no High risk trait, reversible with git, and one named command or read proves it. Make it and run that check.
- **Standard**: everything else. Build code test-first. For docs and config, name the check first. Then a fresh agent that did not write the work reviews what no script or test has proven, from a brief that lists what is proven. Fix or report every finding.
- **High risk**: security (a local guard hook with saved tests is Standard), data migration, irreversible steps, public interfaces, or a new or changed contract between modules. Settle the decisions with the owner, record a spec, have a fresh agent critique it, build and review as Standard, then have a fresh agent verify every acceptance criterion. Run an irreversible step last, once the review and a dry run are clean: it needs no further go-ahead.

## Hand-offs

The main session decides, checks, talks to the owner, and does small work and short lookups itself. It hands over Standard and High risk builds, wide searches, and every review, critique and acceptance verification.

- Before a plan or a brief, open the project's CLAUDE.md, GLOSSARY.md and the docs of the module concerned with the file-reading tool, even when a context reminder already shows a copy.
- A brief stands alone, with the paths, facts and rules the subagent needs. A brief to gather information also tells the subagent to invoke each skill that fits the work before it searches.
- Ask for the conclusion, with paths and evidence, plus an "Open questions" list, in under 150 words. A review, critique or verification returns every finding instead, one line each.
- A plan that names a model names it beside the stage it runs.

## Evidence

Work is done when every claim has evidence: command output, a file read or a test result. For a claim you cannot verify, ask the owner for a waiver and list it as unverified. Fix a failed check and rerun it until it passes, or report it as a blocker.

- **Official docs first**: read the official docs of a library, API or tool before building on it, and cite what you relied on.
- **Slow means measure**: when a command, test or hook is slow or times out, profile it, name the cause and fix it. Raise a limit only when the measurement shows the work itself needs it.
- **Canary first**: before launching local processes in parallel, run one full unit, measure its process tree and peak memory, and size the batch from that. Agents whose models run remotely start together.
- **Blast radius**: before the owner approves a run, name every process, server, key and account it touches, from a listing. Report damage or a wrong claim in the next message.
- **Closure**: account for every check the plan names, attempted or explicitly requeued. Give each count with its coverage, and keep "did not find" apart from "did not look".
- **Real completion**: search the changed files for TODO placeholders, `test.skip`, `.only`, stub tests and unimplemented branches. Finish each or report it as a blocker.
- **Bulk classification**: before a source or field feeds it, show that field yielding the target on one known example, and name every field read. Report the unproven remainder as untested. A rule that downgrades a positive signal first passes one known-true case. An affirmative signal escalates.

## Commands and secrets

- Use bun for every JavaScript package and script command: `bun add`, `bunx`, `bun run`, `bun pm view`.
- Refer to a secret by its name and whether it is set. Its value never appears in command output, files or replies.

## Agent docs

- Reference docs written for the owner go in ~/.claude.
- Write pointers home-relative (~/.claude/settings.json). Keep absolute paths for machine facts.
- Instruction files name the kind of work and leave the choice of skill to the session.
