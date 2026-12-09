# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: write an `httptest` probe in `middleware/` (package `middleware`) and `go test -run` it.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go`, a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it (both in the table's order). CHANGELOG.md is per-release and not edited per change.
- Response-writer wrappers: decide each of http.Flusher, http.Hijacker, http.Pusher, io.ReaderFrom and `Unwrap()` (http.ResponseController) explicitly; see `middleware/compress.go` and `middleware/wrap_writer.go`.

## Standing criteria

- The existing test suite still passes with `-race`; `go vet ./...` is clean; `gofmt -l .` prints nothing.
- No new dependencies (go.mod unchanged).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush, Hijack, Push and http.NewResponseController against the wrapper; a buffering wrapper must not send bytes before the handler returns.
- Buffering writers (trigger: the wrapper holds status/headers until the handler returns): against a real httptest server with and without the wrapper, compare declared and `http.TrailerPrefix` trailers set after the first write (as headers and as trailers, including a `Trailer` header deleted or renamed after the first write), a 1xx WriteHeader after the final status (must not reach the wire), and Write after Hijack (must return `http.ErrHijacked`).
