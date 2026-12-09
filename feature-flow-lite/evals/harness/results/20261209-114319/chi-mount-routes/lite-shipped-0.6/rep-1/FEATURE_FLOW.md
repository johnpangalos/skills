# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only.

## Checks

- Full: `go test -race ./...`; `go vet ./...`; `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run '<TestName>' .` (router) or `go test -race ./middleware`
- Run it: write a `zz_redteam_*_test.go` in package `chi` that builds a router and calls `Walk` / `Routes()` / `ServeHTTP` via `httptest`.

## Conventions

- Router/tree fix: code in `tree.go` or `mux.go`; regression test as a `TestXxx` function in `tree_test.go` (tree/Walk behavior) or `mux_test.go` (routing behavior), plain `testing` with `t.Fatalf`/`t.Errorf`, no assertion libraries. CHANGELOG.md is not updated per fix (release entries only).

## Standing criteria

- The existing test suite still passes with `-race`; `go vet` and `gofmt -l` are clean.
- No new dependencies; no exported API change unless the request asks for one.

## Reviewer checklist

- The change follows the patterns around it (naming, test placement, comments).
- Walk/Routes output for routers that don't hit the changed case is identical to before (compare against `git stash`ed baseline).
- Never compare `http.Handler` values with `==`: `http.HandlerFunc` is uncomparable and panics at runtime.
- Walk/Routes tests must not pin output that isn't served: every expected route must be served by the reported handler (check with httptest). A catch-all `/x/*` registered on a mount shadows the subrouter's routes for that method, and `Mount("/")` inside `Route()` reports `/p/*/x`; both are known pre-existing quirks.
