# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only.

## Checks

- Full: `go test ./...` (CI runs `make test`, i.e. `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`
- Run it: library; probe with `httptest` in a throwaway `zz_redteam_*_test.go` in package `chi`

## Conventions

- Router/tree fix: change in `mux.go`/`tree.go`, regression test in `mux_test.go` or `tree_test.go` (table-driven `t.Run` subtests are common). CHANGELOG.md is only updated at release, not per change.
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` are clean.
- Public behavior of Walk/Routes/routing doesn't change for routers the change isn't about.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Walk/Routes output is unchanged for `bigMux()` (diff before/after).
- Mount installs stub endpoints (`mSTUB`) on `pattern` and `pattern/`; anything that inspects endpoints must account for them.
