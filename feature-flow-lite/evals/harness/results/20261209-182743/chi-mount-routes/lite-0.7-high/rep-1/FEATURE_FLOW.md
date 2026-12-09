# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, plus `middleware/`.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test -run TestName ./middleware`
- Run it: write a probe `_test.go` (named `zz_redteam_*`, deleted afterwards) or a scratch `main` that builds a router and uses `httptest`

## Conventions

- Router/tree change: `mux.go` / `tree.go`, tests in `mux_test.go` / `tree_test.go` (plain `testing`, table tests with `t.Run`, no assertion libraries); README only when public API changes. CHANGELOG.md is release-only, not edited per change.
- Middleware change: `middleware/<name>.go`, tests in `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes on CI's Go versions (go.mod's minimum up to latest).
- No new dependencies; public API changes follow the patterns around them.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Router changes: nest it (Route inside Route, Mount of a plain `http.Handler`, inline `With`/`Group`), and check `Walk`/`Routes()` output against what actually serves requests. Walk names a subrouter's `/` route `<mount>/` (it rewrites `/*/` to `/`), even though it also serves at `<mount>`. That is existing behaviour, not a finding.
