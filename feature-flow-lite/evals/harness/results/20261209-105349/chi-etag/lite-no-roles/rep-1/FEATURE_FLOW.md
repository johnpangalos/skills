# Feature Flow: chi

## Kind

Existing codebase of a Go library (HTTP router `github.com/go-chi/chi/v5` + `middleware` package); stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` in a test or a scratch `main.go` outside the repo

## Conventions

- New middleware: `middleware/<name>.go`, tests in `middleware/<name>_test.go` (package `middleware`, plain `testing` + `httptest`, no assertion libs); a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link in the list below it. CHANGELOG.md is release-only; don't edit it.
- A middleware that wraps `http.ResponseWriter` follows `compress.go`: provides Flush, Hijack, Push (error when the underlying writer lacks it) and `Unwrap()`.

## Standing criteria

- The existing test suite still passes, with `-race`.
- `go vet ./...` is clean and `gofmt -l .` prints nothing.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment style, README table and link list).
- Anything the sibling (e.g. `compress.go` for writer wrappers) does that the new code should and doesn't is a finding.
- Writer-wrapper tests that depend on net/http's own header handling (Content-Type sniffing, 304 header stripping, trailers, Hijack) go through `httptest.NewServer`; `httptest.ResponseRecorder` behaves differently and hides mistakes in both directions.
- Writer wrappers: behaviour of 1xx, WriteHeader twice, headers changed after the first write, trailers, Flush, Hijack, HEAD, empty body — compared against the unwrapped handler.
