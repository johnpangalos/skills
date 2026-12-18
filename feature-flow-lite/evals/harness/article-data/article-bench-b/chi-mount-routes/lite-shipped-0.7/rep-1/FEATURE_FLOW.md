# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`
- Run it: write a scratch `zz_redteam_*_test.go` in the package that builds a router and drives it with `httptest`; delete it afterwards

## Conventions

- Router/tree fix: code in `tree.go` / `mux.go`, regression test in `tree_test.go` or `mux_test.go` as a table-driven `tests := []struct{name ...}` with `t.Run`.
- New middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.
- CHANGELOG.md is not updated per change (last entry is a release section), so don't add one.

## Standing criteria

- Public API stays backward compatible (v5 module).
- Routing behaviour and `Walk`/`Routes()` output stay the same for routers the change isn't about: diff a before/after snapshot.

## Reviewer checklist

- Nest it: Route inside Route, Mount inside Mount, with `Use`/`With` middleware at each level; check middleware counts passed to `Walk`.
- Every route `Walk` reports is actually served by the handler it reports, and every served route is reported.
- Trailing-slash and `/*` variants of a pattern (Mount registers `p`, `p/` and `p/*`).
- Registration order: the same two registrations in both orders.
