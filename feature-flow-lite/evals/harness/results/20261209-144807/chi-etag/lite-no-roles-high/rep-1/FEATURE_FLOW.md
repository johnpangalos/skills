# Feature Flow: chi

## Kind

Existing codebase of a Go library: `net/http` router (`chi`) plus a `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest` recorder or `httptest.NewServer` with a `chi.NewRouter()` using the middleware

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`, often through `chi.NewRouter()`), a row in README.md's "Core middlewares" table (alphabetical-ish) plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table. CHANGELOG.md is only updated at release time, not per change.
- Response-writer wrappers: forward Flush/Hijack/Push like `compress.go` and `wrap_writer.go` do, unless forwarding would break what the wrapper promises.

## Standing criteria

- The existing test suite still passes; `go vet ./...` is clean; `gofmt -l .` prints nothing.
- A new public feature follows the Conventions above.
- Minimum Go version is the one in `go.mod`; don't use newer stdlib APIs.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link).
- Anything the closest sibling middleware does that the new code should and doesn't is a finding.
- Writer wrappers: compare wrapped vs unwrapped output (status, headers, body) for HEAD, error statuses, empty bodies, multiple writes, headers set after the first write, Flush, Hijack.
- Writer wrappers that delay writing: diff the raw wire bytes against net/http for trailers set after the body (declared `Trailer:` keys and `http.TrailerPrefix` keys, which net/http only sends on chunked responses), Hijack after a write, and Write after Hijack.
