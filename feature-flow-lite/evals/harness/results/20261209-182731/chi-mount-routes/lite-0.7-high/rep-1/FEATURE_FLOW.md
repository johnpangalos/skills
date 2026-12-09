# Feature Flow: chi

## Kind

Library: go-chi/chi, a Go HTTP router (module root package `chi`, plus `middleware/`).

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .`
- Run it: no app; probe with a scratch `main` or a `zz_redteam_*_test.go` in the package that builds a router and calls `chi.Walk`, `Routes()` or `httptest`.

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`; regression test in `mux_test.go` or `tree_test.go` next to related tests, `TestXxx` with table-driven `t.Run` cases, standard library only (no assertion libraries).
- CHANGELOG.md is not updated per change (release notes link to GitHub compare).

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above; public API stays backward compatible.

## Reviewer checklist

- The change follows the patterns around it (naming, comments, test style).
- Anything the sibling code does that the new code should and doesn't is a finding.
- Routing, `Walk` and `Routes()` agree: every route `Walk` reports is served by the handler it reports, and output for routers outside the change's scope is unchanged.
- `Walk` already ignores precedence between sibling patterns (a static route under `Route("/")` that a sibling `/{id}` mount shadows is still reported). Before blaming a change for a "reported but not served" probe hit, reproduce the same shape without the change on the old code.
