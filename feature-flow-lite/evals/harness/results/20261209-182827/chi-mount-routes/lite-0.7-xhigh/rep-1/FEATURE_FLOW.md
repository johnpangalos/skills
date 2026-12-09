# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware/` package; no deps beyond stdlib.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` then `./middleware`, Go 1.23–1.26, Linux and Windows)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing (CONTRIBUTING asks for `goimports -w .`)
- Targeted: `go test -race -run TestName .` (router) or `./middleware`
- Run it: build a `chi.NewRouter()` in a test and drive it with `httptest.NewServer` / `httptest.NewRecorder`

## Conventions

- Router bug fix: code in `mux.go` / `tree.go`, regression test in the matching `*_test.go` (`tree_test.go` holds the `Walk` tests), table-driven with `t.Run` where there are cases. No CHANGELOG entry (it only carries release compare links).
- New router API (method, option): `chi.go` interface, `mux.go`, README listing, tests in `mux_test.go`.
- New middleware: `middleware/<name>.go` + `middleware/<name>_test.go`, README middleware table.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code builds on the oldest Go in the CI matrix (go.mod `go` line).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the closest sibling does that the new code should and doesn't is a finding.
- Routing changes: what `Walk` / `Routes()` report matches what the router actually serves (send the request and check which handler runs), including through `Route`, `Mount`, `Group` and `With`.
- `Mux.updateSubRoutes` reads `tree.routes()`; a change to `routes()` must not stop NotFound/MethodNotAllowed propagating to subrouters.
- Known, pre-existing: `Walk` reports a subrouter's route even when a more specific parent route or mount shadows it. Check an over-report against the unchanged code (a `git worktree` of HEAD) before calling it a regression.
