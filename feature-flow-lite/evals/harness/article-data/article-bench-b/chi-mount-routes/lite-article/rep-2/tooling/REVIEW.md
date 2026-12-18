# Review

<!-- Read by code review tools and by feature-flow's review. Keep the last line. -->

A finding is something that would make this change wrong to merge: behavior that is wrong or
contradicts the request, a regression, a failing check, a convention the repo follows that the
change skips, docs or help text the code doesn't back, or new behavior without a test.

- Give a file and a line as evidence for every finding, and a command and its output when you
  reproduced it.
- When a problem follows a pattern, say where else the pattern occurs, so the fix covers all of it.
- Skip lockfiles, generated files, and anything `scripts/check.sh` already checks.

## What to check here

- The change follows the patterns around it (naming, tests in the `*_test.go` file next to the
  code, table tests with `name`/`setup`/`expected`); README updated when public API changes.
- Routing changes: what `Walk`, `Routes()` and `Find` report must match what a request actually
  routes to, including Mount stubs (`/x`, `/x/`), `/x/*` mounts, and the order routes are registered.
- No new dependencies; chi stays stdlib-only and supports the four latest Go versions (go.mod).
- Tests don't depend on global state other tests change (`RegisterMethod` adds methods to every mux).

Report five nits at most.
