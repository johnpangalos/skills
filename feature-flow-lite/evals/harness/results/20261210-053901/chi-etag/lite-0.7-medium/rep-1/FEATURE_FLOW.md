# Feature Flow: chi

## Kind

Existing codebase of a Go library: an HTTP router (`chi`) plus a `middleware` subpackage, stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`, Go 1.24–1.27, Linux and Windows)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(handler)` in a scratch test for real-wire probes

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`, often through a `chi.NewRouter()`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is per-release only; no entry per change.
- Middleware that wraps the ResponseWriter: decide Flush, Hijack, Push and Unwrap explicitly (see `compress.go`, `wrap_writer.go`); errors read `chi/middleware: ...`.
- Go version floor is the `go` line in go.mod (1.24); don't use newer stdlib APIs.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public middleware follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, README row and link, test file next to the code).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- Wrapped ResponseWriters: Flush/Hijack/Push/Unwrap through `http.NewResponseController` behave as the doc comment says; an unsupported capability returns an error that wraps `http.ErrNotSupported`, and a buffering wrapper doesn't stop the writer from sniffing Content-Type.
