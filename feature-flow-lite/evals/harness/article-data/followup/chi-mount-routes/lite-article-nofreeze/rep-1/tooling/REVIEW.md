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

- The change follows the patterns around it (naming, table-driven tests next to the code's
  siblings in `*_test.go`, godoc on exported identifiers); public API stays backward compatible.
- Routing tree changes: `Walk`/`Routes()`, `Find`/`Match` and actual request serving must agree on
  what is routable, including subrouters from `Route()`/`Mount()`, routes registered before and after
  a mount on the same pattern, trailing slashes, `With`/`Group` middlewares and `RegisterMethod`.
- No new allocations or work on the request hot path (`FindRoute`, `ServeHTTP`) without a benchmark.
- New middleware forwards the optional `http.ResponseWriter` interfaces it should
  (Flusher, Hijacker, Pusher) via `middleware.WrapResponseWriter`.

Report five nits at most.
