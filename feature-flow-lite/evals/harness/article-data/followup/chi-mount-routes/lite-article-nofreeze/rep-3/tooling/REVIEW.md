# Review

<!-- Read by code review tools and by feature-flow's review. Keep the last line. -->

A finding is something that would make this change wrong to merge: behavior that is wrong or
contradicts the request, a regression, a failing check, a convention the repo follows that the
change skips, docs or help text the code doesn't back, or new behavior without a test.

- Give a file and a line as evidence for every finding, and a command and its output when you
  reproduced it.
- When a problem follows a pattern, say where else the pattern occurs, so the fix covers all of it.
- Skip anything `scripts/check.sh` already checks.

## What to check here

- The change follows the patterns around it in mux.go/tree.go and the test style of
  mux_test.go/tree_test.go (table tests, plain `testing`).
- Routing changes: nested `Route`/`Mount`/`Group`/`With`, trailing slashes, param and regexp
  segments, catch-alls and custom methods still route as before.
- Walk / Routes() / Find changes: compare the output for routers the change shouldn't affect
  against the code before it; Mount() registers stub endpoints (mSTUB) on `/p`, `/p/`, `/p/*`.
- Hot path (FindRoute, ServeHTTP) gains no allocations.
- A test that checks a route is served sends a request through ServeHTTP: Match/Find count
  a Mount() stub as a match even when the mounted router 404s.

Report five nits at most.
