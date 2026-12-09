# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`, Go 1.24–1.27 on Linux and Windows)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewRecorder` / `httptest.NewServer` around a `chi.NewRouter()` in a test

## Conventions

- New middleware: `middleware/<name>.go` plus `middleware/<name>_test.go` (package `middleware`, stdlib `testing` only, no assertion libraries); a row in the README "Core middlewares" table (alphabetical-ish, padded columns) and its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table. CHANGELOG.md is not updated per change.
- Response-writer wrappers: forward `Flush`, `Hijack`, `Push` and `Unwrap` the way `compressResponseWriter` in `middleware/compress.go` does, unless that would break what the wrapper promises.
- Doc comments on every exported identifier, starting with its name.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, README table and link, doc comments).
- Anything the closest sibling does (e.g. `Compress` for writer wrappers) that the new code should and doesn't is a finding.
- Writer wrappers: behaviour with and without the middleware is identical except for the documented differences, across WriteHeader/Write/Flush/Hijack call orders.
- Buffering writers: headers go out as they were at the first WriteHeader/Write (net/http ignores later changes except trailers), and a Hijack after a buffered write sends that write first.
- Check HEAD bodies, trailers and Content-Length through `httptest.NewServer`; `httptest.ResponseRecorder` records bodies written on HEAD that a real server drops.
