# Feature Flow: chi

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its
`middleware` package; stdlib only, no third-party dependencies.

## Checks

- Full (CI runs `make test`, i.e. `go test -race -v .` and `go test -race -v ./middleware`, on
  Go 1.24–1.27, Linux and Windows):
  - `go test -race ./...`
  - `go vet ./...`
  - `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: an `httptest.NewServer` with a `chi.NewRouter()` in a scratch `_test.go` or `main.go`
  outside the repo, hit with `curl -i` or `http.Client`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func,
  `middleware/<name>_test.go` next to it (package `middleware`, usually driving a
  `chi.NewRouter()` with `httptest`), and a row in README.md's "Core middlewares" table plus its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it.
- CHANGELOG.md is only updated at release time with a compare link; features don't add entries.
- Package-level identifiers share one namespace across `middleware/*.go` (e.g. `etagHeaders`
  already exists in nocache.go): check for collisions before naming helpers.
- `go.mod` says `go 1.24`: don't use language or stdlib features newer than that.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README row and link).
- Anything the closest sibling middleware does that the new code should and doesn't is a
  finding. For response-writer wrappers the sibling is `compress.go` / `wrap_writer.go`: decide
  for Flush, Hijack, Push, Unwrap (and so `http.ResponseController`) whether to forward each.
- Response writer wrappers: differential test against the unwrapped handler for status,
  headers (including headers set after the first write and trailers), body, 1xx responses
  (before and after the final status).
- Middleware that reads or changes the body: compose it with Compress in both orders, and say
  in the doc comment which order is supported.
