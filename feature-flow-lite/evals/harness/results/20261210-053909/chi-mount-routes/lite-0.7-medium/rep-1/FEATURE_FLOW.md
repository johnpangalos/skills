# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), plus `middleware/` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router then middleware with `-race -v`)
- Full: `go vet ./...`
- Full: `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`

## Conventions

- Router/tree change: code in `mux.go` / `tree.go`, tests in `mux_test.go` / `tree_test.go`
  (table tests with `t.Run`, plain `t.Fatalf`, no assertion library).
- Middleware change: `middleware/<name>.go`, tests in `middleware/<name>_test.go`.
- New public feature: mention in README.md if it's user-facing. CHANGELOG.md is written at
  release time, not per change.

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Router changes: check nested `Route`/`Mount`/`Group`, trailing-slash patterns, and that
  `Walk`/`Routes()` output is unchanged for routers the change isn't about.
