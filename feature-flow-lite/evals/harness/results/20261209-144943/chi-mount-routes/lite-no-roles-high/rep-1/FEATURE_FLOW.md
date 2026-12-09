# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, plus `middleware/` package.

## Checks

- Full: `go test -race ./...`, `go vet ./...`, `gofmt -l .` (must print nothing). CI runs `make test` (race tests for `.` and `./middleware`) on Go 1.23–1.26.
- Targeted: `go test -race -run TestName .` (router) or `./middleware`
- Run it: `httptest.NewServer(r)` plus the `testRequest` helper in `mux_test.go`

## Conventions

- Router fix or feature: code in `mux.go` / `tree.go`, tests beside it in `mux_test.go` / `tree_test.go` (table-driven `t.Run` where there are several cases); README only for new public API. CHANGELOG.md is written at release time, not per change.
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new dependencies.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the sibling does that the new code should and doesn't is a finding.
- Routing changes: nested `Route`/`Mount`/`Group`/`With`, trailing slashes, URL params and the
  registration order (before vs after a Mount on the same pattern) each behave the same in
  serving, `Find`/`Match`, `Routes()` and `Walk`.
- Walk prints a mounted sub-router's `/` route as `<mount>/` even though it serves at `<mount>`; a
  second `<mount>/` entry from an outer route is two real endpoints, not a duplicate.
