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

- The change follows the patterns around it (naming, doc comments, tests in the `_test.go` file
  of the same package next to the code they cover); chi has no runtime dependencies, so none
  get added.
- Routing-tree changes keep request matching, `Routes()`, `Walk` and `Find` consistent with each
  other, including for the `Mount`/`Route` stubs on `pattern` and `pattern+"/"`.
- Hot paths (`FindRoute`, `ServeHTTP`) gain no allocations; run the existing benchmarks when
  they're touched.
- Nested routers: a subrouter mounted inside a subrouter, `Group`, `With` and inline middlewares.

Report five nits at most.
