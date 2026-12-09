---
name: feature-flow-lite
description: Use when implementing a feature, building a small project, or tracking down and fixing a bug across files, with a four-role subagent pipeline (investigator, implementor, simplifier, reviewer) and a capped fix loop. The main Opus conversation orchestrates; Haiku subagents do the work.
---

# Feature Flow Lite

Four named agents and one loop. The main conversation (Opus) writes the acceptance criteria,
hands the work to Haiku, runs the checks itself, and stops after two fix rounds. In
blind-judged benchmarks on features and bug fixes in real repos, this scored above plain Opus
at about the same cost, and took about two and a half times as long. Every role runs on every
task in an existing codebase: left to judgment, the investigator and simplifier were skipped in
every benchmarked run, and running them costs a few cents. The acceptance criteria and the
reviewer's checklist matter more than the subagents' model.

## Roles

Each role is a named agent in this skill's `agents/` folder with its model, effort and tools
pinned in frontmatter. Spawn it as `feature-flow-lite:<agent>` and leave `model` and `effort`
off the call so the pins hold. If those agent types aren't listed (the skill was installed
somewhere that doesn't load `agents/`), use `general-purpose` with the model below, start the
prompt with `ROLE: <role>`, and end it with the result template.

| Agent | Model / effort | Tools | When |
|---|---|---|---|
| `investigator` | haiku / low | Read, Grep, Glob | Every task in an existing codebase, first. Maps the code, the conventions, similar code to copy the shape of, and docs that contradict the code. |
| `implementor` | haiku / medium | Read, Edit, Write, Bash, Grep, Glob | Every run: builds the change, running targeted tests as it goes and the full checks once at the end. |
| `simplifier` | haiku / medium | Read, Edit, Write, Bash, Grep, Glob | Every task, straight after the implementor. Makes the change simpler without changing behavior: splits or inlines helpers it gave a flag or mode parameter, rewrites over-engineered parts the plainer way, removes dead code. |
| `reviewer` | haiku / medium | Read, Grep, Glob, Bash | Every run, after the simplifier, alongside the full checks. Red team: writes and runs probes to break the change. |

No agent can spawn another; the main conversation spawns all of them.

The plugin also ships a mod in `hooks/` that starts once this skill is invoked. It never blocks a
spawn or a tool call; it keeps the handoffs and the loop honest:

- It puts the latest `ACCEPTANCE CRITERIA:` and `TRIGGERED CHECKS:` blocks back into any
  implementor or reviewer handoff that drops them, and rewrites each triggered check in the exact
  words of `references/checks.md`.
- It copies the reviewer's [blocking] findings, word for word, into the next implementor handoff
  under `REVIEWER'S BLOCKING FINDINGS:`.
- It adds notes to results: on a review with a [minor] finding that says a test can't fail (that
  is [blocking]); on the implementor run that used the last fix round; on an implementor run that
  changed no test file; and when you edit a repo file yourself mid-run.
- It records per-role tokens and time, which `/ff-usage` prints.

Act on its notes.

## As a workflow

The same flow also ships as a named workflow, `feature-flow-lite:workflow`
(`workflows/workflow.js`): a script runs the steps, the fix-round cap and the handoffs, and Opus
agents write the criteria, do the final read and settle criteria that contradict each other. Run it
only when the user asks for the workflow: call the Workflow tool with that name and the request as
`args`, a string or an object:

- `{ request, mode: 'criteria' }` stops after the acceptance criteria and returns them with a
  `setup`. Show the user the criteria, then run it again with `{ request, setup }`, the user's
  edits in `setup.acceptance_criteria`, to build from exactly those.
- `candidates` (1 to 3, default 1) is how many first builds run side by side in separate
  checkouts; the one that passes the checks with the fewest blocking review findings is kept.
  1 builds once in the repo. More than 1 costs more time and didn't improve results in testing.

While it runs it logs a steer file (`.git/ff-steer.md`). To pass the run a note from the user,
write it there: the next checks step reads it, every later handoff carries it, and a note that
says to stop ends the run at that step. When it returns, report from what it returns and edit
nothing yourself: an open finding goes to the user, with an offer of another run. To answer a
question about the run afterwards, read the `run_summary` it returns.
Otherwise run the flow here.

## Project file

What holds for every change in one repo lives in that repo, in `FEATURE_FLOW.md` at the repo
root: the kind of project, its check commands, its conventions for each kind of change, standing
criteria and the reviewer's checklist. Read it before step 1 of every run.

If it doesn't exist, write it first from `templates/project-criteria.md` in this skill's folder.
In an existing repo, fill it from the CI workflow, package scripts or Makefile (Checks) and from
how the last few similar changes were added (`git log --stat`, Conventions); for a new project,
fill it from the request and the kind's defaults, and add the commands once the implementor has
set them up. Keep the kind's default standing criteria and checklist only where they apply.
Don't stop to ask about it; say in the report that you wrote it so the user can edit and commit
it.

When a run teaches something the file should have said (a check CI runs that it didn't list, a
convention the final read caught, a reviewer finding that will recur), add one line to the
right section and name it in the report. A miss that a diff can show and a probe can reproduce
belongs in the Reviewer checklist with its trigger. Never remove a line the user wrote.

## Flow

1. **Acceptance criteria.** Before spawning anything, write a short list of testable
   statements of what done looks like. Include the requirements the request only implies and
   spell out how they combine ("filterable" plus "works without JavaScript" means the filter
   works with JavaScript off; "today" means the user's local day). For a new project, a short
   README with run instructions is a criterion. Numbers in a spec are floors. Add the project
   file's standing criteria, and its conventions for this kind of change (changelog entry,
   docs, man page, shell completions, README tables, where its tests live). If it has none for
   this kind yet, look at how a similar feature was added, require the same, and add the line
   to the project file.

   **Sibling.** In an existing repo, also find the closest existing sibling of what you're adding
   (another middleware, utility, flag, parameter type) and read it. Every behavior it has that
   the new code shares a reason for becomes a criterion: optional interfaces or methods it
   forwards, every registry, ordering table, completion or docs page it appears in
   (`git log -S<sibling name> --stat` shows where), and how it reports errors. If the new code
   wraps or stands in for something (a response writer, a stream, a handler, a parameter type),
   list every optional interface or capability the wrapped thing can have and require the new
   code to forward or handle each one the way the sibling does, where it does what the sibling
   does. Where it doesn't (it buffers what the sibling streams, say), decide each one against
   what the new code promises instead: a buffering writer's Flush, ReadFrom or Hijack must not
   send the buffered bytes early, so forwarding Flush as a streaming sibling does is a bug
   there. Write that decision as the criterion. Copy the sibling's user-facing
   behavior too: how it shows in help output, how its errors, bounds and defaults are worded.
   Name the sibling's path in FILES. When the request changes the wrapped thing's behavior on
   purpose (buffer what it would stream, rewrite a header it would pass through), list each
   change as an `APPROVED DIFFERENCES:` line, and write it as something a probe can check.

   **Hostile inputs.** Under each criterion that takes input, list two or three inputs a careless
   build gets wrong (malformed list members, empty, huge or zero values, values past the
   integer range, an interrupt mid-run, output that fails to write, a value that matches a
   reserved word, a case where the right answer can't be computed, where omitting beats
   emitting something wrong). They go to the implementor as cases to test and to
   the reviewer as cases to reproduce.
2. **Investigator**, on every task in an existing codebase (skip it only for a new project in
   an empty repo). Give it the request and your acceptance criteria. Pass its findings into the
   implementor's handoff under FILES and CONSTRAINTS, and add any convention it finds to the
   acceptance criteria, unless it contradicts one: a convention copied from code that does
   something different (streams where this buffers) loses to the criterion.
3. **Implementor** with the handoff below. It works tests first: an executable test for every
   acceptance criterion and hostile input, run and seen to fail, before any non-test code, and it
   returns which test covers which criterion. Give it, as `TRIGGERED CHECKS:`, the items in
   `references/checks.md` in this skill's folder whose trigger the request or the criteria
   already match, so its tests cover them too (a concurrent test for shared state, a property
   test for an invariant). Copy each item word for word, Trigger, Check and From lines included;
   don't paraphrase, shorten or add to them, and put nothing else under that heading. Its CHECKS
   include a targeted test command (the test file or package for the code it changes), so it
   doesn't run the full suite while it works. The end-of-work CHECKS are the repo's own full set: the test suite plus every lint,
   format and typecheck the project runs (the project file's Checks), even ones the request
   didn't name.
4. **Simplifier**, on every task, straight after the implementor: its end-of-work run of the full
   checks is the check before simplifying, so don't run them again in between. Give it the diff
   and the acceptance criteria. First snapshot the tree, so its edits can be undone without a
   fix round: `t=$(mktemp -u) && GIT_INDEX_FILE=$t git add -A && GIT_INDEX_FILE=$t git write-tree; rm -f $t`
   prints a tree id and leaves the index alone.
5. **Checks and review, together.** In one message, run the full check set (Bash) and spawn the
   reviewer (Agent), both in the foreground, so they run at the same time on the simplified tree.
   The reviewer gets the same acceptance criteria and hostile inputs. It is a red team: it
   writes and runs probes that try to break each criterion and hostile input, and only
   reproduced failures count as blocking. Pass along the commands it needs to run the project
   (the project file's Run it line, or the repo's `verify` skill if it has one) and its Reviewer
   checklist as `PROJECT CHECKLIST:`. Before spawning it, read the diff against
   `references/checks.md` in this skill's folder and copy every item whose trigger matches into
   `TRIGGERED CHECKS:`, word for word; usually 2 to 5 match. One reviewer, well briefed, beats
   several: don't add reviewers. Every later implementor and reviewer handoff in the run carries
   the same `TRIGGERED CHECKS:` block, unchanged, alongside the findings it has to fix or
   re-check.
   - The reviewer's probe files in the repo are named `zz_redteam_*`, and it deletes them before it
     finishes. A check failure that names only such a file, or a package that didn't build
     because of one, isn't the change's: re-run that check once the reviewer has returned.
   - If a check fails that passed in the implementor's own end-of-work run, and the failure is in
     what the simplifier touched, put its files back from the snapshot
     (`git restore --source=<tree id> -- <its FILES TOUCHED>`) and re-run the checks, rather than
     spending a fix round on it.
6. **Final read**, as soon as the checks and the reviewer return, before any fix round. Read the
   whole diff yourself against the sibling and the hostile inputs, as a maintainer reviewing it
   would. Anything they'd send back (a missing capability, a wrong edge case, a docs sentence the
   code doesn't back, an edit to an unrelated line) goes into fix round 1, with the blocking
   findings and the failing checks.
7. **Fix loop.** Every [blocking] finding the reviewer returns goes to the implementor, including
   a race the reviewer reproduced only in a widened copy: that is a real bug, not an edge case.
   Don't downgrade a blocking finding or fix it yourself; if you think one is wrong, say why in
   the report and send it anyway. The checks that judge the change stay out of its reach: the
   implementor never edits the acceptance criteria, the triggered checks or a test the reviewer
   named. Put every blocking finding, failing check and final-read item into the round's one
   handoff, and start it with the line `FIX ROUND: change only what the findings and failing
   checks below name; keep everything else as it is.` After the implementor returns, run the
   full checks and an incremental review (only the changed hunks plus the reviewer's earlier
   findings) together, in one message, as in step 5, then read the hunks that round changed
   yourself. Stop after two rounds and report what passed, what still fails, and the open
   findings. A fix round is any implementor call after the first, whatever sent it
   (failing checks, review findings, the final read, a fix that broke something): there are at
   most two in a run, and after the second, what still fails goes in the report instead of a
   third implementor call. Style nits are reported, not looped on.
8. **Last checks.** After the last fix round, if the only failures are formatting or lint, run the
   repo's own formatter or lint autofix on the files the change touched (never the whole repo),
   re-run those checks, and say so in the report. Anything else that still fails goes in the
   report.
9. **Report** the outcome and which agents ran.

## Handoff

```
GOAL: <one or two sentences: what done looks like>
FILES: <paths to read or change; what you already know about them>
CONSTRAINTS: <scope limits, files not to touch, no new dependencies, etc.>
ACCEPTANCE CRITERIA:
- <the list from step 1, word for word>
APPROVED DIFFERENCES: <wrappers only: what the request changes about the wrapped thing on purpose>
CHECKS: <targeted test command while working; full test and lint commands for the end>
PROJECT CHECKLIST: <reviewer only: the project file's Reviewer checklist, word for word>
TRIGGERED CHECKS: <the matching items from references/checks.md, word for word>
```

Every implementor and reviewer handoff carries the `ACCEPTANCE CRITERIA:` block unchanged. The
agents already return this result format, so don't restate it:

```
STATUS: pass | fail | blocked
SUMMARY: <2-3 sentences>
FILES TOUCHED: <paths, or "none">
FINDINGS: <bulleted; reviewers tag each [blocking] or [minor]>
CHECKS: <command -> pass/fail, one line each>
OPEN QUESTIONS: <anything the main conversation must decide, or "none">
```

## Not for

One-line fixes (do them directly), questions (answer directly), and codebase-wide audits or
migrations across thousands of files (suggest a dynamic workflow, starting with one directory
or one rule).
