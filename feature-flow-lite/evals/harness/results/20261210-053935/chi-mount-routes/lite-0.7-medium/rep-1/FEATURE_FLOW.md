# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -run TestName .`
- Run it: build a router in a scratch `_test.go` or `main` and drive it with `httptest`.

## Conventions

- Router fix or feature: code in `mux.go`/`tree.go`, tests in `mux_test.go` (behaviour via
  `httptest` + `testRequest`) or `tree_test.go` (tree/Walk); table tests with `t.Run`.
- CHANGELOG.md is only updated at release time; no entry per change.
- New public feature: README section where the sibling feature is documented.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- `Routes()` and `Walk` output stays unchanged for routers the change isn't about.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the sibling does that the new code should and doesn't is a finding.
- Routing changes: nest it (Route in Route, Mount of a Mux and of a plain handler, Group,
  With) and check serving, `Find`, `Routes()` and `Walk` agree.
