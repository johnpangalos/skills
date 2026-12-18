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

- The change follows the patterns around it: doc comment on exported identifiers, tests next to
  the middleware, README middleware table row and its pkg.go.dev link.
- Response-writer wrappers: status, headers and body match the unwrapped writer except where the
  middleware means to differ; check WriteHeader twice, Write without WriteHeader, 1xx statuses,
  headers changed after WriteHeader, Flush, Hijack, and a panicking handler.
- HTTP semantics: HEAD, 304, empty bodies and error statuses get the headers RFC 9110 calls for.
- Anything the closest existing sibling (often `Compress` or `wrap_writer.go`) does that the new
  code should and doesn't.
- No new dependencies in go.mod; code works on the minimum Go version in go.mod.

Report five nits at most.
