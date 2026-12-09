# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus the `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test` = `go test -race -v .` and `./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName .` or `go test -race -run TestName ./middleware`
- Run it: build a router in a `_test.go` and drive it with `httptest.NewServer` / `testRequest`

## Conventions

- Router/tree fix: `mux.go` / `tree.go`, regression test in `mux_test.go` (routing behaviour) or `tree_test.go` (tree, `Walk`, `Routes()`), plain `testing` with `t.Fatalf`, table-driven `t.Run` where there are several cases.
- Middleware change: `middleware/<name>.go`, tests in `middleware/<name>_test.go`.
- New HTTP method or user-visible feature: also README.md. CHANGELOG.md only links release diffs; don't add entries.

## Standing criteria

- The existing test suite still passes under `-race`.
- A new public feature follows the Conventions above.
- `Walk` / `Routes()` output stays unchanged for routers the change isn't about.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Routing changes: nest it (Route in Route, Mount of a `*Mux` and of a plain `http.Handler`, `With`/`Group` inline muxes) and check both serving and `Walk` agree.
- `Walk` already reports subrouter routes that a parent route shadows, and the reverse. Before calling a Walk difference a regression, compare it with the same router minus the change's trigger on HEAD.
- Anything the sibling code path does that the new code should and doesn't is a finding.
