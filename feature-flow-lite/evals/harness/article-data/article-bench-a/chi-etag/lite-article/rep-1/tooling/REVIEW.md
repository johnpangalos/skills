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

- The change follows the patterns around it: naming, doc comments, tests next to the code,
  README middleware table row and its pkg.go.dev link.
- Middleware wrapping http.ResponseWriter: Flush, Hijack, Push, Unwrap and
  http.ResponseController behave correctly for what the wrapper promises (a buffering writer
  must not send bytes early); status and headers set after the first write behave as without it.
- HTTP semantics: HEAD, 1xx, 304 and error statuses; headers allowed on each.
- Nothing newer than the oldest Go version in go.mod.

Report five nits at most.
