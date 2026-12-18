# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus the `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer` with a `chi.NewRouter()` and the middleware under test (see `testRequest` in `middleware/middleware_test.go`)

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `t.Parallel()`, table tests, `testRequest`
  helper against `httptest.NewServer`), a row in README.md's "Core middlewares" table and a
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below it.
- CHANGELOG.md is only updated at release time; don't add entries per change.

## Standing criteria

- The existing test suite still passes; `go vet ./...` and `gofmt -l .` are clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link).
- A middleware that wraps the ResponseWriter: compare with `wrap_writer.go` for Flush, Hijack,
  Push and ReadFrom, and with `http.ResponseController` (an `Unwrap` method lets it bypass the
  wrapper).
