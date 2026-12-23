---
name: feature-flow-lite
description: Use when implementing a feature, building or redesigning a page or small project, or tracking down and fixing a bug across files, in a repo whose rules the change has to follow.
---

# Feature Flow Lite

You own the change from request to report. This says what done means and how much to check it. How
to get there is up to you.

1. **Say what done looks like.** Before any code, list it as testable statements, including what the
   request only implies. Read the closest thing the project already has and match it: how it behaves,
   where it's registered, how it's documented and tested. List what the new code can meet at runtime
   and what should happen then.
2. **Build it.** Do what was asked; other work worth doing goes in the report. Everything on the list
   that code can check gets a small test that fails without the change. While you work, run only the
   tests for what you just changed.
3. **If people will look at it,** choose an idea that could only belong to this project, taken from its
   real content, and carry it all the way through without making anything harder to read. Look at it
   rendered, at phone and desktop widths and in every theme, and fix what looks worst.
4. **Have it tested by someone who didn't build it.** Read the whole diff once as the maintainer. Then
   give one fresh `general-purpose` subagent, in the foreground, the request, your list, and how to run
   the new version and the old one, but not your reasoning. Ask it to use the thing the way its users
   will and try to break it: awkward input, mistakes, interruptions, and anything that worked before
   and now differs. If people will look at it, ask for a picky designer's critique too. It changes
   nothing in the repo and returns only what it reproduced. Fix what you can reproduce yourself, check
   what the fix touched, and stop after one round.
5. **Run everything CI runs,** once, on the final tree, and regenerate whatever the change makes stale.
   If something fails, fix it and rerun only what the fix touches.

Go further only where a mistake is hard to undo or hard to see: migrations, money, auth, shared state,
concurrency. When a change has several parts or will run past about 500 lines, hand searching, writing
tests from your list and running checks to `general-purpose` subagents with `model: haiku`.

**Report** the outcome, the test for each point on the list, the checks and their results, what's still
weak or couldn't be checked, and other work you noticed.

If the repo has a `FEATURE_FLOW.md`, read it first and follow it. If it doesn't, don't write one.

Not for one-line fixes, questions, or migrations across thousands of files.
