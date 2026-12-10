# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage.

## Checks

- Full (CI runs `make test`, i.e. `go test -race -v .` and `go test -race -v ./middleware`, on Go 1.24–1.27, Linux and Windows):
  - `go test -race ./...`
  - `go vet ./...`
  - `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` with a `chi.NewRouter()` in a scratch test or `_examples/`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, table tests, `httptest`), a row in the
  README "Core middlewares" table and a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link line below it, both alphabetical-ish. CHANGELOG.md is not updated per change.
- Go version floor is go.mod's `go` line; don't use newer stdlib APIs.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new dependencies (chi is stdlib-only).

## Reviewer checklist

- The change follows the patterns around it (naming, README row and link, doc comment).
- A response-writer wrapper is compared against `compress.go` / `wrap_writer.go`: Flush, Hijack,
  Push, Unwrap are each forwarded or deliberately not, and buffering never leaks bytes early.
- For a writer wrapper, compare it with plain net/http (same handler, with and without the
  middleware) rather than asserting what net/http "should" send. net/http drops TrailerPrefix
  trailers on small bodies, drops buffered bytes on Hijack, and strips Content-Type and
  Content-Length from a 304 by itself, so check headers the wrapper hands down with httptest.NewRecorder.
- Anything the sibling middleware does that the new code should and doesn't is a finding.
