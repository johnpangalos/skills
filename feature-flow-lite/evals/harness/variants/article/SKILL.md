---
name: feature-flow-lite
description: Use when implementing a feature, building a small project, or tracking down and fixing a bug across files. You write the acceptance criteria and own the result; Haiku subagents take whatever parts of the work they can do more cheaply.
---

# Feature Flow Lite

You own the change from request to a pull request someone else merges. It is ready when every
acceptance criterion holds, each has a test that would fail if it didn't, `scripts/check.sh`
passes, a fresh reviewer has looked for problems, and what it confirmed is fixed.

The parts that must happen don't rest on this text alone, because an instruction can be skipped or
lost after a compaction. This plugin's Stop hook runs `scripts/check.sh` whenever you try to finish
and sends you back with the failure if it doesn't pass (it gives up after three tries, so say in
the report if it did). Acceptance tests you freeze can gain tests but can't lose or change lines;
edits that would are blocked, and the Stop hook checks them again.

Start every run with `bash <this skill's folder>/hooks/start.sh` from the repo, which turns the Stop
hook on for this repo until the checks pass.

## Using Haiku subagents

A `general-purpose` subagent with `model: haiku` costs a small fraction of what you do per
token. Hand work to one wherever that lowers the cost of the run without lowering the result:
work you can brief in a self-contained handoff and check from what it returns, such as mapping
code you haven't read, writing tests and code to criteria you've written, or probing a finished
diff for failures. Set `effort` on the call (`low` for reading and mapping, `medium` for writing
code or probes). Keep for yourself the parts that need your judgment, such as the acceptance
criteria and deciding whether a finding is real, and anything quicker to do than to brief.
Spawn subagents in the foreground; they don't spawn their own.

A handoff carries the goal, the files and constraints you know about, the acceptance criteria
word for word, the commands to run, and the shape of the answer you want back. Ask for a short
result, not file dumps or full logs.

## What lives in the repo

Keep in the repo only what can't be read from the code, each where other tools and sessions find it
too, not just this skill:

- `scripts/check.sh`: every check CI runs (tests, lint, format, typecheck), in one command that exits
  non-zero when any fails. The Stop hook runs it, so keep it fast enough to run on every finish.
  If the repo already has one command for this, the script calls it.
- `REVIEW.md`: what a reviewer of this repo checks. Code review tools read it as well as this skill.
- `.claude/skills/verify/SKILL.md`: how to run the project the way a user would, from a fresh
  clone, with test data only, including one thing that should fail. It is how a probe exercises the
  change; it never replaces a test.
- `FEATURE_FLOW.md` at the repo root: the kind of project, its conventions for each kind of change
  (changelog, docs, completions, where tests live) and its standing criteria.

Read them before you start. Write any that are missing from the files in `templates/` in this
skill's folder: from the CI workflow, package scripts or Makefile for the checks, from how the
last few similar changes were added (`git log --stat`) for the conventions, and from the request
and the kind's defaults for a new project. Don't stop to ask; say in the report what you wrote so
the user can edit and commit it.

When a run teaches something one of them should have said (a check CI runs that the script
skipped, a convention you caught late, a review finding that will recur), add one line to the right
file and name it in the report. Never remove a line the user wrote.

## What the run needs

**Acceptance criteria, first.** Before any code changes, write a short list of testable
statements of what done looks like. Include the requirements the request only implies and spell
out how they combine ("filterable" plus "works without JavaScript" means the filter works with
JavaScript off). Numbers in a spec are floors. Add `FEATURE_FLOW.md`'s standing criteria and its
conventions for this kind of change.

- **Sibling.** In an existing repo, find the closest existing sibling of what you're adding
  (another middleware, flag, parameter type) and read it. Each behavior it has that the new code
  shares a reason for becomes a criterion: interfaces it forwards, every registry, table, docs
  page or completion it appears in (`git log -S<sibling name> --stat` shows where), how it
  reports errors and words its help. If the new code wraps something, decide for each capability
  the wrapped thing can have whether the new code forwards it, against what the new code
  promises (a buffering writer's Flush must not send buffered bytes early).
- **Hostile inputs.** Under each criterion that takes input, list two or three inputs a careless
  build gets wrong: empty, huge, zero or out-of-range values, malformed list members, an
  interrupt mid-run, output that fails to write, a value matching a reserved word.

**Acceptance tests, first, then frozen.** Before the code, write the tests that say when it's done:
one or a few per criterion, checking behavior the way a user would, through the surface a user sees
(end to end where there is one). Unit tests can all pass while the feature is broken. Where a
behavior has to hold for every input, test it as a property; where behavior has to stay the same,
run generated inputs through today's code, save the results, and compare against them later. Keep
the set small enough that a reviewer would read every test. The hostile inputs get tests too,
written before the code. Run them all and see each fail today, for the reason you expect. Then
freeze the acceptance tests with `bash <this skill's folder>/hooks/freeze.sh <test files>`, because
the tests that judge the change must not be weakened to make it pass. Tests found later go next to
them as new tests. If a frozen test turns out to be wrong, leave it and say why in the report.

**Triggered checks.** `references/checks.md` in this skill's folder lists misses that earlier
reviews let through, each with a trigger. Every item whose trigger the request, the criteria or
the diff matches gets checked the way the item says, and its test belongs in the diff.

**Full checks.** `scripts/check.sh` passes on the final tree, not just the tests the change touched.
The Stop hook holds you to it.

**A try at breaking it.** Before review, the finished diff gets an adversarial pass: probes that
try to break each criterion and hostile input, run the way `verify` runs the project, with only
reproduced failures counting as blocking. Probe files go outside the repo (in `$TMPDIR`), or are
named `zz_redteam_*` and deleted afterwards.

**A fresh review.** You wrote the change, so you don't review or approve it yourself. Run the
`code-review` skill on the diff if you have it. If you don't, give one fresh subagent the request,
the diff and `REVIEW.md`, and have one more check each of its findings against the code. A finding
needs a file and a line as evidence. One round is enough: fix what was confirmed, rerun what the
fix touched and the checks, and put the rest in the report. If a finding turns out to be wrong, say
why in the report rather than changing code for it.

**Simple code.** Prefer copying a few lines over adding a flag or mode parameter to shared code;
no layers, options or defenses the criteria don't need; no dead code.

## Report

Write the report as the pull request description: what changed; how you tested it, with the
commands and their output; each criterion and the test covering it; the decisions you made on your
own; the risk and how to revert it; what the breaking pass and the review found and what you did
about each; anything still open (including a Stop hook that gave up); what you wrote or added to
the repo files above; and which parts you handed to subagents. Leave the merge to the user.

## Not for

One-line fixes (do them directly), questions (answer directly), and codebase-wide audits or
migrations across thousands of files: split those into one session per task, at most three at a
time and never two that touch the same files.
