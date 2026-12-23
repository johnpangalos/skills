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
2. **When it's finished,** read the whole diff once as the repo's maintainer. Then have it tested by
   someone who didn't build it: one fresh `general-purpose` subagent, in the foreground. Give it the
   request, your criteria, how to run the new version and the old one, and the list below. Leave out
   your reasoning and what you already believe works. It changes nothing in the repo, works in
   throwaway copies, and returns only what it reproduced: the steps, what happened, what should have.
   - The criteria and the interactions, through the surface a user sees.
   - The case you were given with one thing changed at a time: another method, order, nesting level,
     or something added or removed halfway. A reported bug's neighbours usually have it too.
   - Interruptions: a second update, event or failure that arrives while the first is still running.
   - Old against new: run what worked before through both versions and compare everything that comes
     out. A difference nobody asked for is a bug.
   - Where the code walks a tree, matches, merges or parses: a thousand generated inputs against the
     simplest model of the right answer.

   Fix what you can reproduce yourself, with a test for each, and check what the fix touched. One
   round is enough.
3. **Last,** run everything CI runs, once, on the final tree. Read the CI workflow for the list, not
   just the package scripts, and regenerate every checked-in list, snapshot, lockfile or baseline
   the change affects. If something fails, fix it and rerun only what the fix touches. Read each doc
   you changed the way its reader will see it: the rendered man page, help text or web page.

Don't rerun a check that passed on code you haven't changed since. Go further only where a mistake
is hard to undo or hard to see: migrations, money, auth, shared state, concurrency.

## When people will look at it

For a page, a component's look, a chart or an animation, tests can't tell you it's good.

**Find the idea first.** When the look is yours to choose, read the real content before you write
criteria, and note three directions that could only belong to this project: its own jokes, drawings,
objects, habits and words. Drop any that would suit a stranger's site as well, and any that is only a
loud colour, big type or a pattern. Take the one you can carry through every page, and make the thing
itself, drawn and finished, not a hint of it. It must never push the content apart or make it harder
to read.

**Then look.** Render it at phone and desktop widths, in every theme it has, and look at the
pictures, including pages that only share its styles. Zoom in and fix whatever looks worst.

When you think it's finished, treat it as a first draft. The fresh subagent that tests it does two
jobs here, so give it your screenshots too:

- **Use it** as a visitor would, at phone and desktop widths, with a mouse and with only a keyboard:
  fill it with awkward but believable content, make a mistake and put it right, go back and forth,
  and leave it open until anything on a timer has run.
- **Critique it** like a picky designer: what looks generic, unfinished, crowded or broken, and
  whether it could be anyone's, worst first.

Make one full pass on the points you agree with, look again, and stop.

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
