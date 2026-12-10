# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), plus `middleware/` package.

## Checks

- Full: `make test` (runs `go test -race -v .` and `go test -race -v ./middleware`, as CI does on Go 1.23–1.26, Linux and Windows); `go test ./...`; `go vet ./...`; `gofmt -l .` must print nothing
- Targeted: `go test -run TestName .` (router) or `go test -run TestName ./middleware`
- Run it: no app; probe through a `zz_redteam_*_test.go` file in package `chi` using `httptest`

## Conventions

- Router/tree fix: code in `tree.go` or `mux.go`; regression test in `tree_test.go` (tree, Walk) or `mux_test.go` (Mux behaviour), table-driven with `t.Run`, stdlib only (no assertion libraries).
- CHANGELOG.md is not updated per change (it only links release diffs).
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes, including under `-race`.
- A new public feature follows the Conventions above.
- No new dependencies in go.mod (chi is stdlib-only).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs comments).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- Routing changes: nest it (Route in Route, Mount of chi and non-chi handlers, Group, With) and check both serving and `Walk`/`Routes()` output; output for routers the change doesn't target must be identical to before.
- Tests run in one package with global state: `RegisterMethod("BOO")` in mux_test.go adds a method to `methodMap`, so never hardcode the full method list; run new tests in the full package, not just with `-run`.
- `Context.RoutePattern()` trims trailing slashes; tests comparing against Walk paths must use the raw `RoutePatterns`.
