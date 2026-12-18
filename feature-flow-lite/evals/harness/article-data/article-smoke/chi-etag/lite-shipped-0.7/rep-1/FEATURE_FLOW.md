# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest` servers/recorders in a test; no binary to start.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `httptest`, often through `chi.NewRouter()`),
  a row in the README "Middlewares" table and a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link in the reference list below it. CHANGELOG.md is not updated per change.
- A middleware that wraps the ResponseWriter decides for each of Flush, Hijack, Push and Unwrap
  whether to forward it (see `compress.go`).
- Supports the four most recent Go versions (go.mod says `go 1.24`); no new dependencies.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, README table + link, doc comments).
- Anything the sibling middleware does that the new code should and doesn't is a finding
  (e.g. interfaces a wrapped ResponseWriter forwards).
- Response-writer wrappers: differential test against the unwrapped handler for status, headers,
  body, Flush, Hijack.
- Response-writer wrappers: `http.NewResponseController(w).SetWriteDeadline` still works (needs
  `Unwrap`), and the middleware composes with `Compress` and `Recoverer` in both orders.
