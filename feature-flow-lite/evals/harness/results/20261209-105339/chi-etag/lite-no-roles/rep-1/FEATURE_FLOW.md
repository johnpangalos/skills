# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer` around a `chi.NewRouter()` in a test or scratch program

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in the README's "chi/middleware Handler" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table.
- CHANGELOG.md only links release diffs; no entry per change.
- Response-writer wrappers forward `Flush`, `Hijack` and `Unwrap` (see `compress.go`, `wrap_writer.go`); errors read `chi/middleware: ...`.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code builds on the oldest Go in `go.mod`.

## Reviewer checklist

- The change follows the patterns around it (naming, README table and link, doc comment).
- Anything the sibling middleware does that the new code should and doesn't is a finding (forwarded writer interfaces, header handling after WriteHeader, 1xx responses).
- A buffering response writer: diff it against plain net/http on the raw wire for Hijack after Write, and for headers changed through a `Header()` map kept from before WriteHeader.
