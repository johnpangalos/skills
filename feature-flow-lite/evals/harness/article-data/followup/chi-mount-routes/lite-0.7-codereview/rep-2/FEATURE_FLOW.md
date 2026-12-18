# Feature Flow: chi

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router + middleware with -race), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`
- Run it: library; probe with a scratch `_test.go` or a `main` outside the repo using `httptest`

## Conventions

- Router/tree change: code in `mux.go` / `tree.go`, tests in `mux_test.go` / `tree_test.go` (plain `testing`, table tests with `t.Run`, no assertion libs).
- Middleware: `middleware/<name>.go` + `middleware/<name>_test.go`.
- CHANGELOG.md is only updated at release time with a compare link; no per-change entry.

## Standing criteria

- The existing test suite still passes, with `-race`.
- `go vet ./...` clean and `gofmt -l .` empty.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs comments).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- Tests must not hardcode the HTTP method list: other tests call `RegisterMethod` (global `methodMap`), so derive expected methods from `methodMap`.
- Routing-tree changes: Walk/Routes output for routers that don't hit the change is identical before and after (diff it on `bigMux()`).
