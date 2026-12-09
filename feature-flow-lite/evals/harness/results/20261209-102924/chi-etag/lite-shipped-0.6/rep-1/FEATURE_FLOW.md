# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: `httptest.NewServer(r)` with a chi router and `r.Use(middleware.X)` in a scratch `_test.go` file; a real server matters for HEAD, 304 and Content-Length behavior that `httptest.ResponseRecorder` doesn't apply.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in the README "Core middlewares" table (alphabetical-ish, padded to the column) plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. CHANGELOG.md is not updated per change.
- Response-writer wrappers: errors from missing optional interfaces read `chi/middleware: http.Hijacker is unavailable on the writer`; wrappers expose `Unwrap() http.ResponseWriter`.
- Go 1.24 minimum: `any`, `b.Loop()`, `slices`/`maps` are fine; no new dependencies.

## Standing criteria

- The existing test suite still passes; `go vet ./...` and `gofmt -l .` are clean.
- A new public middleware follows the Conventions above.
- No new module dependencies.

## Reviewer checklist

- The change follows the patterns around it (naming, README table row and link, tests next to the code, doc comment).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A wrapper around `http.ResponseWriter` handles Flush, Hijack, Push, ReadFrom and Unwrap deliberately, including through `http.NewResponseController`.
- Trigger: a wrapper that buffers or delays WriteHeader. Compare the raw bytes on the wire with plain net/http for: Flush before the first write, Flush in the middle of the body (Content-Type sniffing), Hijack after a write, 1xx (103) before the final status, and 101.
