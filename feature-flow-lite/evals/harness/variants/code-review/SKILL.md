---
name: feature-flow-lite
description: Use when implementing a feature, building a small project, or tracking down and fixing a bug across files. You write the acceptance criteria and own the result; Haiku subagents take whatever parts of the work they can do more cheaply.
---

# Feature Flow Lite

You own the change from request to report. The work is done when every acceptance criterion
holds, each has a test that would fail if it didn't, the repo's full checks pass, and someone
has tried to break the change and couldn't.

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

## Project file

What holds for every change in one repo lives in that repo, in `FEATURE_FLOW.md` at the repo
root: the kind of project, its check commands, its conventions for each kind of change, standing
criteria and the reviewer's checklist. Read it before you start.

If it doesn't exist, write it first from `templates/project-criteria.md` in this skill's folder.
In an existing repo, fill it from the CI workflow, package scripts or Makefile (Checks) and from
how the last few similar changes were added (`git log --stat`, Conventions); for a new project,
fill it from the request and the kind's defaults. Keep the kind's default standing criteria and
checklist only where they apply. Don't stop to ask about it; say in the report that you wrote it
so the user can edit and commit it.

When a run teaches something the file should have said (a check CI runs that it didn't list, a
convention you caught late, a review finding that will recur), add one line to the right section
and name it in the report. Never remove a line the user wrote.

## What the run needs

**Acceptance criteria, first.** Before any code changes, write a short list of testable
statements of what done looks like. Include the requirements the request only implies and spell
out how they combine ("filterable" plus "works without JavaScript" means the filter works with
JavaScript off). Numbers in a spec are floors. Add the project file's standing criteria and its
conventions for this kind of change (changelog entry, docs, completions, where tests live).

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

**Tests first.** Every criterion and hostile input gets an executable test, run and seen to fail
before the code that makes it pass, through the surface a user sees where there is one. The
tests that judge the change don't get weakened to make them pass.

**Triggered checks.** `references/checks.md` in this skill's folder lists misses that earlier
reviews let through, each with a trigger. Every item whose trigger the request, the criteria or
the diff matches gets checked the way the item says, and its test belongs in the diff.

**Full checks.** The repo's own full set (the project file's Checks: tests plus every lint,
format and typecheck) passes on the final tree, not just the tests the change touched.

**A try at breaking it.** Before you call it done, the finished diff gets an adversarial pass: probes
that try to break each criterion and hostile input, and the project file's Reviewer checklist,
with only reproduced failures counting as blocking. Probe files outside the repo, or named
`zz_redteam_*` and deleted afterwards. Then read the whole diff against the sibling as a
maintainer would: an edge case, a missing capability, a docs sentence the code doesn't back, an
edit to an unrelated line.

**A fresh review.** Once the try at breaking it is done, run the `code-review` skill on the diff, once.
If you don't have it, give one fresh subagent the request and the diff, and have one more check each
of its findings against the code. A finding needs a file and a line as evidence.

**Fix until it holds.** Fix what the checks, the breaking pass and the review find, and re-check what the fix
touched. Keep going until nothing blocking remains. If a finding turns out to be wrong, say why in
the report rather than changing code for it. Style nits go in the report, not into more rounds.

**Simple code.** Prefer copying a few lines over adding a flag or mode parameter to shared code;
no layers, options or defenses the criteria don't need; no dead code.

## Report

The outcome, the criteria and the test covering each, the checks and their results, what the
breaking pass tried, what the review found and what you did about it, anything still open, and which parts you handed to subagents.

## Not for

One-line fixes (do them directly), questions (answer directly), and codebase-wide audits or
migrations across thousands of files.
