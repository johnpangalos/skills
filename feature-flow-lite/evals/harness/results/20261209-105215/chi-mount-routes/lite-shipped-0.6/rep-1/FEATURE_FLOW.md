# Feature Flow: chi

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5), with a `middleware` subpackage.

## Checks

- Full: `go test -race ./...`, `go vet ./...`, `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run '<TestName>' .` (router) or `go test -race ./middleware`
- Run it: library only; probe with a throwaway `zz_redteam_*_test.go` in package `chi` that builds a router and calls `Walk` / `Routes()` / `ServeHTTP` via httptest.

## Conventions

- Router/tree fix: code in `tree.go` or `mux.go`; regression test in `tree_test.go` (tree/Walk) or `mux_test.go` (mux behavior), plain `testing` with `t.Fatalf`, no third-party assertion libs. CHANGELOG.md is only updated at release time, not per change.

## Standing criteria

- The existing test suite still passes; `go vet` clean; `gofmt -l .` prints nothing.
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, tests in `*_test.go` beside the code).
- `Walk`/`Routes()` output for routers without the change's target case is identical before and after (compare against `git stash` baseline on a varied router).
- A test that expects a Walk entry must also be served by ServeHTTP with that handler. Walk still lists subrouter routes that a parent wildcard shadows (existing behavior), so don't write that into new tests.
