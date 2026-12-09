# Feature Flow: chi

## Kind

Existing codebase of a Go library: the chi HTTP router (`github.com/go-chi/chi/v5`) and its
optional `middleware` package; standard library only, no third-party dependencies.

## Checks

- Full (CI runs `make test` on Linux and Windows, Go 1.24 through 1.27):
  - `go clean -testcache && go test -race ./...`
  - `go vet ./...`
  - `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` in a probe test, or a `main` outside the repo that imports the
  module via a `replace` directive.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func,
  tests in `middleware/<name>_test.go` (package `middleware`, helpers such as `testRequest` and
  `assertEqual` in `middleware_test.go`), a row in README's "Core middlewares" table plus its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table.
- CHANGELOG.md is written per release (compare links only); individual changes don't add entries.
- A response-writer wrapper decides each capability (Flusher, Hijacker, Pusher, io.ReaderFrom,
  `Unwrap` for `http.ResponseController`) explicitly; see `wrap_writer.go` and `compress.go`.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- No new dependencies in go.mod; code compiles with the go.mod minimum (Go 1.24).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link).
- Anything the sibling middleware does that the new code should and doesn't is a finding.
- A wrapped `http.ResponseWriter`: run handlers with and without the middleware and diff status,
  headers and body, including Flush, Hijack and `http.ResponseController` calls.
- A buffering writer: compare with and without it when the handler writes nothing and an outer
  middleware writes after it returns (Timeout's 504), and when Flush or Hijack come before the
  first Write; net/http commits a 200 on Flush and sends headers on Hijack.
- Tests that start real servers must not bind fixed ports that other tests use.
