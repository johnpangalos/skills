# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` in a test or a scratch `main` outside the repo

## Conventions

- New middleware: `middleware/<name>.go` plus `middleware/<name>_test.go` (package `middleware`,
  `httptest`, often through a `chi.NewRouter()`); a row in README "Core middlewares" table and its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below it.
- CHANGELOG.md is not updated per change (releases only link to the compare view).
- A response-writer wrapper follows `compress.go`: Hijack forwarded (error if unsupported), Flush
  defined; decide Unwrap deliberately (it lets `http.ResponseController` bypass the wrapper).

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` are clean.
- A new public middleware follows the Conventions above (tests next to it, README row + link).
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment style, README table and link).
- Anything the sibling middleware does that the new code should and doesn't is a finding
  (forwarded interfaces: Flusher, Hijacker; behaviour on HEAD; 1xx informational responses).
- Wrapped writers: compare wrapped vs unwrapped output for status, headers, body, and headers set
  after the first write.
- Buffering writers: Hijack after a Write sends the buffered output first, and Write after Hijack
  returns `http.ErrHijacked`; a no-op Flush must also stay a no-op via `http.ResponseController`.
