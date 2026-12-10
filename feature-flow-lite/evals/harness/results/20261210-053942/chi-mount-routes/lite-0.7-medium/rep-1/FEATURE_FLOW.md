# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), plus `middleware/` package.

## Checks

- Full: `gofmt -l .` (must print nothing); `go vet ./...`; `make test` (`go clean -testcache`, then `go test -race -v .` and `go test -race -v ./middleware`). CI runs Go 1.23–1.26 on Linux and Windows.
- Targeted: `go test -run TestName .` or `go test -run TestName ./middleware`
- Run it: build a `chi.NewRouter()` in a test and drive it with `httptest`.

## Conventions

- Router/tree fix: change `mux.go`/`tree.go`; regression test in `tree_test.go` (tree, `Walk`, `Routes()`) or `mux_test.go` (routing behaviour), table-driven with `t.Run`. No CHANGELOG entry per change (release notes link to the compare view).
- New middleware or middleware option: `middleware/<name>.go` and `middleware/<name>_test.go`; README middleware table if it's a new middleware.
- New HTTP method support: `chi.go` interface, `mux.go`, `tree.go` method maps, README.
- Tests stay stdlib-only (no assertion libraries); module `go` version allows `slices`.

## Standing criteria

- The existing test suite still passes under `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet` is clean.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the sibling does that the new code should and doesn't is a finding.
- Changes to `Walk`/`Routes()`: diff old and new output over many generated routers (nested `Route`, `Mount` of routers and plain handlers, trailing slashes, `With`); output may change only where the request says, and every reported route must serve its own handler.
