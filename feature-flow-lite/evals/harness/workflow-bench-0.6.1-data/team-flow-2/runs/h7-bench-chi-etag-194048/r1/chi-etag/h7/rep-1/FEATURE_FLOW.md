# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5) with a stdlib-only `middleware` subpackage; no third-party dependencies.

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `go test -race -v -run TestName ./middleware` (probes are httptest servers in a scratch `zz_*_test.go` file in package middleware)
- A change is shipped as a git tree object, not a commit, so probe it outside the shared working tree with `git archive <tree> | tar -x -C <tmpdir>` (`git worktree add` fails on a tree).

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package middleware, using `testRequest`/`assertEqual` helpers from `middleware_test.go`), a row `| [Name] | description |` in README.md's "Core middlewares" table and a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it. CHANGELOG.md is not edited per change.
- Response-writer wrappers: forward the optional interfaces the sibling forwards (see `middleware/compress.go`, `middleware/wrap_writer.go`), and provide `Unwrap() http.ResponseWriter`.
- Buffering writers (ETag) implement `FlushError` as well as `Flush`, as no-ops while buffering, because `http.NewResponseController` calls `FlushError` before it follows `Unwrap`. Without it, a controller `Flush` bypasses the buffer through `Unwrap`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- If-None-Match / list-header parsers (trigger: any code that splits a header list on commas while tracking quotes): probe a malformed member that has a stray quote followed by a valid member (`bo"gus, "abc"`). One unbalanced quote must not swallow the members after it; skip malformed members up to the next comma.
- Buffering response writers (trigger: a writer that holds the status/body until the handler returns): a second `WriteHeader` must still reach the inner writer, as in `compress.go`, so net/http's "superfluous WriteHeader" log is not silently lost.
