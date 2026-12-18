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

- The change follows the patterns around it: one file per middleware in `middleware/`, tests in
  `middleware/<name>_test.go`, a row and a pkg.go.dev link in the README's middleware table.
- No new dependencies: chi is stdlib-only (`go.mod` has no `require`).
- Code must build on the four most recent Go versions (see `go.mod` and the CI matrix).
- Middleware that wraps `http.ResponseWriter`: check what it does with `Flush`, `Hijack`,
  `Unwrap` (and so `http.ResponseController`), and writes after the handler returns, against
  what the middleware promises; compare with `wrap_writer.go` and `compress.go`.
- Middleware that sets response headers or status: check HEAD, 304, empty bodies, multiple
  writes, headers set after the first write, and error statuses.
- Middleware that delays WriteHeader (buffering): headers changed after the handler's first
  write must still be ignored and declared trailers must still go out as trailers, as net/http
  does without the middleware.

Report five nits at most.
