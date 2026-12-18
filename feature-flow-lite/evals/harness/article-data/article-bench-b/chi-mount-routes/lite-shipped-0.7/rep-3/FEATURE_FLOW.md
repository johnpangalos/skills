# Feature Flow: chi

## Kind

library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router package then `./middleware`, with `-race`); `go vet ./...`; `gofmt -l .` must print nothing
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`
- Run it: no app; probe with an `httptest` server or `Walk` in a `zz_redteam_*_test.go` file, deleted afterwards

## Conventions

- Router/tree fix: change `tree.go` or `mux.go`, with the test in `tree_test.go` (tree, Walk, Routes) or `mux_test.go` (routing behaviour), named `TestXxx` with table tests where several cases share a shape. CHANGELOG.md only lists releases; no entry per change.
- Middleware: `middleware/<name>.go` + `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes, under `-race`.
- `go vet ./...` is clean and `gofmt -l .` prints nothing.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the sibling does that the new code should do and doesn't is a finding.
- For tree/Walk changes: check `Route`, `Mount` of a `*Mux`, `Mount` of a plain `http.Handler`, `Group`, `With`, and nesting, and compare what `Walk` reports with what actually routes.
