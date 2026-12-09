# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` subpackage; stdlib only, no dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` then `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: a `chi.NewRouter()` driven with `httptest.NewRecorder()` / `httptest.NewServer` in a test or a scratch `main` outside the repo

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, driven through a `chi.NewRouter()` with `httptest`), a row in README's "Core middlewares" table (alphabetical-ish) plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table. No CHANGELOG entry (the changelog only links release diffs).
- Response-writer wrappers: forward the optional interfaces the sibling `compressResponseWriter` forwards (Flush, Hijack, Push, Unwrap) unless forwarding would break the wrapper's promise.
- Supported Go versions: the four most recent (go.mod says `go 1.24`); don't use stdlib APIs newer than that.

## Standing criteria

- `go test -race ./...`, `go vet ./...` pass and `gofmt -l .` prints nothing.
- A new public middleware follows the Conventions above (file, test file, README row and link).

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment style, README row and link); anything the sibling middleware does that the new code should and doesn't is a finding.
- Wrapped writers: differential test against the unwrapped handler for status, headers, body, Flush, Hijack, `http.NewResponseController`, and headers mutated after the first write.
- Buffering writers: a Flush before WriteHeader still fixes the status at 200, as net/http does (a later WriteHeader(404) must not win).
- Header list parsers (If-None-Match and friends): fuzz against a reference; a missing comma, junk after a member, and `*` inside a list must not match.
