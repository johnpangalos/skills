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

- Public API of package `chi` stays backward compatible (v5); no new exported names without need.
- Routing hot paths (`FindRoute`, `findRoute`, `ServeHTTP`) gain no allocations; run the
  benchmarks in tree_test.go / mux_test.go if they are touched.
- Changes to the tree must hold for Route(), Mount() of a chi router, Mount() of a plain
  http.Handler, Group(), With(), and patterns with and without a trailing slash.
- `Walk`/`Routes()` must agree with what the router actually serves: test both together.
- Mount() registers three nodes (`p`, `p/`, `p/*`); a change about mount collisions must cover all three, including a handler registered on `p/*` after the mount.
- No new dependencies; go.mod stays dependency-free.
