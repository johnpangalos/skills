# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi`), root package plus `middleware/`.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .`
- Run it: write a scratch `main` or `_test.go` outside the repo that builds a `chi.NewRouter()` and calls `chi.Walk` / `httptest`.

## Conventions

- Router/tree fix: code in `tree.go` or `mux.go`, regression test next to its siblings (`tree_test.go` for Walk/Routes, `mux_test.go` for routing), plain `testing` with `t.Fatalf`/table tests, no assertion libraries.
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.
- CHANGELOG.md is written per release, not per change; don't add entries for fixes.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new dependencies.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Router changes: check nested `Route`/`Mount`/`Group`/`With` combinations, and that routing behavior (not just introspection) is unchanged.
- Walk/Routes changes: output for routers that don't hit the changed case is identical to before (diff against the base commit).
