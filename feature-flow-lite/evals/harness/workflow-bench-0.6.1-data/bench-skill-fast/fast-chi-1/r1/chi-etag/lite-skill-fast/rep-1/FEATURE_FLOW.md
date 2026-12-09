# Feature Flow: chi

## Kind

Existing codebase of a Go library (HTTP router `github.com/go-chi/chi/v5` plus `middleware` package); stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: write a `_test.go` probe using `httptest.NewRecorder` or `httptest.NewServer` with a `chi.NewRouter()` and the middleware under test.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in the README "Core middlewares" table and a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link in the link block below it. CHANGELOG.md is only updated at release time; don't touch it.
- Response-writer wrappers: look at `middleware/wrap_writer.go` and `middleware/compress.go` for how Flush, Hijack, Push, ReadFrom and Unwrap are handled.

## Standing criteria

- The existing test suite still passes; `go vet ./...` is clean; `gofmt -l .` prints nothing.
- No new dependencies (stdlib only).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush, Hijack, Push, ReadFrom, Unwrap and `http.NewResponseController` against the wrapper, before and after the first Write.
- Buffering response-writer wrappers: compare raw wire bytes against the unwrapped handler on a real `httptest.NewServer` for Hijack after Write/WriteHeader/Flush, Write after Hijack (must return `http.ErrHijacked`), 1xx after the body, headers changed after an explicit `WriteHeader`, and declared/`http.TrailerPrefix` trailers.
