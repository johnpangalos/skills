---
name: feature-flow-lite
description: Use when implementing a feature, building a small project, or tracking down and fixing a bug across files, in a repo whose rules the change has to follow.
---

# Feature Flow Lite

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
