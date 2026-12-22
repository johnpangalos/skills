---
name: feature-flow-lite
description: Use when implementing a feature, building a small project, or tracking down and fixing a bug across files, in a repo whose rules the change has to follow.
---

# Feature Flow Lite

## Haiku subagents: required

You plan and judge; Haiku does the work. Every run hands these jobs over, however quick they look:

1. **Map** (`effort: low`), before you read any code: the files and lines that matter, the closest
   sibling and everywhere it is registered, documented and tested, the repo's written conventions
   that apply, and the commands CI runs.
2. **Tests and code** (`effort: medium`), from the criteria and the design you wrote: the files to
   touch, the interfaces, the approach for the hard part. Haiku writes the tests, sees them fail,
   and implements until they pass. Split parts that share no files between agents, shared code
   first.
3. **Checks** (`effort: low`), on the final tree: Haiku runs everything CI runs, regenerates the
   checked-in lists, fixes what fails, and returns only what it couldn't fix.

You write the criteria and the design, read the finished diff once, try to break it, and decide what
counts as a finding. Send fixes back to an agent unless they're a few lines.

**Keep your own thread small.** Your tokens are the cost of this run, and Haiku's are close to
free. Every file you open and every log you print is paid for again on each later turn. So open only
the lines a map or a finding points at, send command output to a file and print its last lines, batch
tool calls, and don't redo work an agent has shown you passing.

**Handoffs.** `general-purpose`, `model: haiku`, in the foreground; agents that don't depend on
each other go out together in one message. A handoff names the goal, the files, the criteria (put
them in a file outside the repo and pass its path), the commands to run and the short answer you
want back. If a result is wrong or thin, send it back once with what's missing, then finish that
part yourself and say so in the report.

## What done means

The change is done when every point below holds on the final tree.

**Criteria first.** Before any code, list what done looks like as testable statements, including
what the request only implies. Read the closest existing sibling of what you're adding: each
behavior it has that the new code shares a reason for is a criterion, and so is every registry,
table, docs page, completion and changelog where it appears (`git log -S<sibling name> --stat`).

**Interactions.** List the existing features the new code can meet at runtime: what wraps it, what
it wraps, what runs beside it, and the states it can start in (server-rendered, nested, loaded
late, cancelled halfway, disabled). For each one that can happen, decide what should happen and
test it with the real feature, not a stand-in.

**Tests.** Every criterion and interaction has a test that fails without the change, through the
surface a user sees. Add the inputs a careless build gets wrong: empty, huge, out of range,
malformed. Keep the tests small and fast.

**Everything CI runs.** Read the CI workflow, not just the package scripts, and run each command it
runs. Regenerate every checked-in list, snapshot, lockfile or baseline the change affects.

**Try to break it.** With the checks green, write throwaway probes against the criteria and the
interactions. Fix what you reproduce, then rerun what the fix touched. Read the whole diff once as
the repo's maintainer: docs the code doesn't back, unrelated edits, code nothing needs.

**Report.** The outcome, the test for each criterion, the checks and their results, and anything
still open.

If the repo has a `FEATURE_FLOW.md`, read it first and follow it.

Not for one-line fixes, questions, or migrations across thousands of files.
