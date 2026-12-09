# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi`), root package plus `middleware/`.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName .` (or `./middleware`)
- Run it: write a probe `main` or `_test.go` outside the repo that builds a router and calls `chi.Walk` / `Routes()` / `httptest`

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, regression test next to the related tests in `mux_test.go` or `tree_test.go` (table-driven `t.Run` subtests are common). CHANGELOG.md is written per release, not per PR.
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes, with `-race`.
- `go vet ./...` is clean and `gofmt -l .` prints nothing.
- No change to the public API unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, table-driven tests, comments).
- Nested and mounted routers (`Route`, `Mount`, `Group`, `With`) behave the same alone and nested.
- `Walk` / `Routes()` output is unchanged for routers the request doesn't target (diff against the base commit).
