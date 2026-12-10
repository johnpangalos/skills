# Feature Flow: chi

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5), stdlib only, plus `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test -run TestName ./middleware`
- Run it: library; probe with `net/http/httptest` against a `chi.NewRouter()` in a `_test.go` file

## Conventions

- Router/tree fix: tree.go or mux.go, tests in tree_test.go / mux_test.go as table tests with `t.Run` subtests; no CHANGELOG entry (release notes link to compare views).
- New middleware or option: middleware/<name>.go with middleware/<name>_test.go; README table if user-facing.
- New HTTP method: chi.go interface, mux.go, tree.go methodMap, README.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- Walk/Routes output for routers unaffected by a change stays identical.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- Tree changes: check Mount (Mux and plain http.Handler), Route, Group, With, trailing-slash and root ("/") patterns, and that Walk output matches what httptest actually routes.
