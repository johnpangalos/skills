# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), no external dependencies.

## Checks

- Full: `go vet ./...`; `gofmt -l .` (must print nothing); `make test` (runs `go test -race -v .` and `go test -race -v ./middleware`)
- Targeted: `go test -run TestName .` or `go test -run TestName ./middleware`
- Run it: library; probe with a throwaway `zz_redteam_*_test.go` in package `chi` that builds a router and calls `Walk`, `Routes()`, `Match` or `httptest`

## Conventions

- Router/tree fix: code in `tree.go` or `mux.go`, a table-driven test in `tree_test.go` / `mux_test.go` next to similar tests (e.g. `TestWalk*`). No CHANGELOG entry (CHANGELOG.md only links release diffs).
- New middleware: `middleware/<name>.go` + `middleware/<name>_test.go`; listed in README's middleware table.

## Standing criteria

- The existing test suite still passes with `-race`.
- No new dependencies in `go.mod`.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Introspection (`Walk`, `Routes()`) agrees with what `Match`/routing actually serves, including nested `Route`/`Mount`/`Group`/`With`.
- Walk/Routes output for routers the change isn't aimed at is unchanged (diff it against the base commit).
