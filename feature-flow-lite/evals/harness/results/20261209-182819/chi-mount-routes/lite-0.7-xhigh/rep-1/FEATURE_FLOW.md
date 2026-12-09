# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only.

## Checks

- Full: `go clean -testcache && go test -race ./...` (CI runs `make test`: `-race` on `.` and `./middleware`, Go 1.23–1.26, Linux and Windows)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName .` (router) or `go test -race -run TestName ./middleware`
- Run it: a library; probe with a scratch `main`/test that builds a `chi.NewRouter()` and drives it with `httptest`

## Conventions

- Router fix or feature: code in `mux.go`/`tree.go`/`chi.go`; tests next to it in `mux_test.go` (routing behaviour, driven with `httptest`) or `tree_test.go` (tree internals, `Walk`). No CHANGELOG entry per change (release notes link the compare view).
- Middleware change: `middleware/<name>.go` with tests in `middleware/<name>_test.go`; doc comment on the exported symbol.
- Tests are plain `testing` with table cases and `t.Fatalf`; no assertion libraries.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Public API (`Router`, `Routes`, `Route`, `Walk`) keeps its signatures; behaviour changes are limited to what the request asks for.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs comments).
- Anything the sibling code does that the new code should and doesn't is a finding.
- Route-tree changes: check `Mount`, `Route`, `Group`, `With` (inline), trailing-slash patterns, and nesting of routers several levels deep; `Walk`, `Routes()`, `Find`/`Match` and real request routing must agree on what is routable.
- Registration order matters in the tree (a later `Mount` overwrites earlier endpoints on its stub patterns): test both orders.
- Route-tree changes that must not alter other output: diff `Walk` and `Routes()` dumps of the old and new code over generated routers. `Walk` reporting a pattern that a static or param sibling shadows already happens on HEAD and isn't a regression.
