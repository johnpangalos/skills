# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only, Go 1.24+.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: `httptest.NewRecorder` / `httptest.NewServer` with a `chi.NewRouter()` in a scratch `_test.go` file

## Conventions

- New middleware: `middleware/<name>.go`, tests in `middleware/<name>_test.go` (package `middleware`), a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is per-release only; no entry per change.
- Response-writer wrappers: follow `middleware/compress.go` / `wrap_writer.go` (forward Flush/Hijack/Push where the semantics allow, provide `Unwrap()`), errors worded `chi/middleware: ...`.

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` clean; no new dependencies.
- A new public feature follows the Conventions above, with a doc comment on every exported identifier.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, README table and link, doc comments).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush, Hijack, Push, `http.ResponseController`, 1xx WriteHeader, and headers set after WriteHeader against a plain `httptest` server.
- Buffering wrappers: also probe Flush before WriteHeader (net/http commits 200) and trailers set after the body (`Trailer:` declared and `http.TrailerPrefix`), compared to an unwrapped handler.
- Header-list parsers (If-None-Match etc.): a malformed member must not hide or create a match, including commas inside quotes (`"x,"y"`) and `*`-prefixed junk (`*abc`).
