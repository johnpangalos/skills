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

- The change follows the patterns around it (naming, table-driven tests in `*_test.go` beside the
  code, no new dependencies); the module still builds on the oldest Go in `go.mod` and CI's matrix.
- Routing changes: `Mount`/`Route` stubs, `Group`/`With` inline muxes, trailing slashes and
  custom methods (`RegisterMethod`) each still route and still show up in `Walk`/`Routes()` the
  same way; `Walk` and the served handler agree.
- Exported API (`Route`, `Routes`, `Walk`, `Context`) keeps its behavior for existing callers.

Report five nits at most.
