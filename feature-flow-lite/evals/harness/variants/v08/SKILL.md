---
name: feature-flow-lite
description: Use when implementing a feature, building or redesigning a page or small project, or tracking down and fixing a bug across files, in a repo whose rules the change has to follow.
---

# Feature Flow Lite

You own the change from request to report. This says what done means and how much to check it. How
to get there is up to you.

## Done means

**Criteria first.** Before any code, list what done looks like as testable statements, including
what the request only implies. Read the closest existing sibling of what you're adding: each
behavior it has that the new code shares a reason for is a criterion, and so is every registry,
table, docs page, completion and changelog where it appears (`git log -S<sibling name> --stat`).

**Interactions.** List the existing features the new code can meet at runtime: what wraps it, what
it wraps, what runs beside it, and the states it can start in (server-rendered, nested, loaded
late, cancelled halfway, disabled). For each one that can happen, decide what should happen and
test it with the real feature, not a stand-in.

**Tests.** Every criterion and interaction that code can check has a test that fails without the
change, through the surface a user sees. Add the inputs a careless build gets wrong: empty, huge,
out of range, malformed. Keep the tests small and fast.

**Scope.** Do what was asked. Other work worth doing goes in the report, not in the diff.

## How much to check

1. **While you work,** run only the tests for what you just changed.
2. **When it's finished,** try once to break it: throwaway probes against the criteria and the
   interactions, then one read of the whole diff as the repo's maintainer. Fix what you reproduce.
3. **Last,** run everything CI runs, once, on the final tree. Read the CI workflow for the list, not
   just the package scripts, and regenerate every checked-in list, snapshot, lockfile or baseline
   the change affects. If something fails, fix it and rerun only what the fix touches.

Don't rerun a check that passed on code you haven't changed since. Go further only where a mistake
is hard to undo or hard to see: migrations, money, auth, shared state, concurrency.

## When people will look at it

For a page, a component's look, a chart or an animation, tests can't tell you it's good. Render it
at phone and desktop widths, in every theme it has, and look at the pictures. Zoom in and fix
whatever looks worst.

When you think it's finished, treat it as a first draft. Give one fresh `general-purpose` subagent,
which hasn't seen your reasoning, the request, how to run the thing and your screenshots, and ask it
to critique the result like a picky designer: what looks generic, unfinished, crowded or broken,
worst first. Make one full pass on the points you agree with, look again, and stop.

## Large features

When the change has several parts or will run past about 500 lines, use Haiku for the bulk work: a
`general-purpose` subagent with `model: haiku`, in the foreground. You write the criteria and the
code. Haiku does the rest:

- **Map** (`effort: low`), before you read any code: the files and lines that matter, the sibling
  and everywhere it's registered, documented and tested, the written conventions, what CI runs.
- **Tests** (`effort: medium`), from your criteria and interfaces, while you write the code.
- **CI's checks** (`effort: low`), on the final tree: run them, regenerate the lists, fix what
  fails, and return only what it couldn't fix.

A handoff names the goal, the files, the criteria, the commands and the short answer you want back.
Open only the lines a map points at, and don't redo work an agent has shown you passing.

## Working with other agents

A subagent's finding is a claim. Reproduce it before you act on it, and drop it if it's wrong or
you disagree. You decide when the work is done, not the reviewer.

## Report

The outcome, the test for each criterion, the checks and their results, what's still weak or
couldn't be checked, and other work you noticed.

If the repo has a `FEATURE_FLOW.md`, read it first and follow it. If it doesn't, don't write one.

Not for one-line fixes, questions, or migrations across thousands of files.
