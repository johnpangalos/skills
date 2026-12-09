# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), plus `middleware/` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router then middleware, with -race), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`
- Run it: write a scratch `main_test.go`/program outside the repo that builds a router and calls `chi.Walk` or `httptest`

## Conventions

- Router fix (tree.go / mux.go): regression test in `tree_test.go` (tree/Walk behaviour) or `mux_test.go` (request routing), plain `testing` with `t.Fatalf`, table tests where there are several cases; no CHANGELOG entry (CHANGELOG only links release diffs).
- Middleware change: code and test side by side in `middleware/<name>.go` / `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes, with `-race`.
- Routing behaviour (what handler a request reaches) doesn't change unless the request asks for it.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- Changes to `Routes()`/`Walk` are checked differentially: the output for routers outside the targeted case is identical before and after.
- Walk/Routes() list each router's own routes; they don't model a parent route shadowing a sub-router's pattern (e.g. `Route("/a/b")` next to `Route("/a")` with `Get("/b")`). A probe hit there is pre-existing, not a regression.
