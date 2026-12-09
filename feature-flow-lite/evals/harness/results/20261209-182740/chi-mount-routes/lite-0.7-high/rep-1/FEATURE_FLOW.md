# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), root package plus `middleware/`.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`
- Run it: library; probe with a scratch `main` or `zz_redteam_*_test.go` in the package using `httptest`

## Conventions

- Router/tree change: code in `mux.go` / `tree.go`, tests in `mux_test.go` / `tree_test.go` (stdlib `testing`, table tests, `t.Fatalf`, no assertion libraries); README only for new public API.
- Middleware change: `middleware/<name>.go` with `middleware/<name>_test.go`.
- CHANGELOG.md is written only at release time (links to the compare view); don't add entries per change.

## Standing criteria

- The existing test suite still passes under `-race`.
- `go vet ./...` and `gofmt -l .` are clean.
- A new public feature follows the Conventions above; no new dependencies in `go.mod`.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Router changes: check `Routes()`, `Walk`, `Match`/`Find` and actual serving agree with each other, including through `Route`, `Mount`, `Group`, `With` and nested subrouters.
- Routability probes: fill a `*` with a multi-segment tail (`x/y`); a sibling `{id}` route catches a single segment first. Try both registration orders around `Route`/`Mount`, since `Mount` overwrites handlers registered earlier on its pattern.
- Anything the closest sibling does that the new code should and doesn't is a finding.
