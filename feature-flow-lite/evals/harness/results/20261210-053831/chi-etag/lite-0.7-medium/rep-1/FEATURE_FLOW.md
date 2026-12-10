# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its `middleware` package; stdlib only, Go 1.24+.

## Checks

- Full (CI runs `make test`, i.e. `go test -race -v .` and `go test -race -v ./middleware`; also run):
  - `go test -race ./...`
  - `go vet ./...`
  - `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(handler)` in a test or a scratch `main` outside the repo.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func,
  tests in `middleware/<name>_test.go` (package `middleware`, `t.Parallel()`, table tests,
  `httptest`), a row in README.md's "Core middlewares" table (alphabetical-ish) plus its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it.
  CHANGELOG.md is only written at release time; don't touch it.
- Response-writer wrappers: decide for Flush, Hijack, Push, ReaderFrom and `Unwrap` (used by
  `http.ResponseController`) whether to forward each, against what the wrapper promises.

## Standing criteria

- The existing test suite, `go vet ./...` and `gofmt -l .` stay clean.
- A new public middleware follows the Conventions above.
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table + link).
- Anything the closest sibling middleware does that the new one should and doesn't is a finding.
- Writer wrappers: behaviour through `http.ResponseController` (Flush/Hijack/Unwrap), 1xx
  informational responses, HEAD requests, WriteHeader called twice, Write without WriteHeader.
- Buffering writers: headers changed after the first Write/WriteHeader and a 1xx sent after the
  final status must be dropped, as net/http does (both slipped through the first ETag draft).
