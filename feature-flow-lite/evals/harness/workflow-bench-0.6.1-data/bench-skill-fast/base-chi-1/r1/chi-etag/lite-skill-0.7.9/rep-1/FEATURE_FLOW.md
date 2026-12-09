# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` package; stdlib only, no dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`, Go 1.24–1.27, Linux and Windows)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race ./middleware -run <TestName>`
- Run it: an `httptest.NewServer` (real server, so HEAD/304 body suppression and Content-Length are real) or `httptest.NewRecorder` wrapping the middleware

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link in the link list below it. CHANGELOG.md is release-only (no per-change entries).
- Response-writer wrappers: the sibling is `compressResponseWriter` in `middleware/compress.go` (forwards Flush, Hijack, Push, Unwrap; errors worded `chi/middleware: ...`).

## Standing criteria

- The existing test suite still passes with `-race`; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above; no new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe with a real `httptest.Server`, not only a recorder, for HEAD, 304, Flush, Hijack and `http.NewResponseController`.
- Buffering wrappers: diff raw bytes against the unwrapped handler for Hijack after a write (net/http flushes first), a Hijack that fails after a write (nothing sent twice), a 1xx after the final status (dropped), and a header set under a non-canonical key (`w.Header()["ETAG"]`).
