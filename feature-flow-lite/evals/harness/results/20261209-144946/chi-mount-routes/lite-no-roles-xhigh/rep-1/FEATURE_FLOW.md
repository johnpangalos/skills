# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), no dependencies beyond the standard
library; supports the four most recent Go releases (go.mod says `go 1.23`, CI runs 1.23–1.26).

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run 'TestName' .` (router) or `./middleware`
- Run it: a `_test.go` file or a scratch module with a `replace github.com/go-chi/chi/v5 => <path>`

## Conventions

- Router fix (tree.go / mux.go): table-driven regression test next to its sibling in
  `tree_test.go` (tree/Walk/Routes) or `mux_test.go` (serving behaviour); `t.Run` per case.
- Middleware change: `middleware/<name>.go` with `middleware/<name>_test.go`.
- CHANGELOG.md is written per release, not per change; don't add entries.
- Commit subjects: `fix: ...`, `feat(mux): ...`, `middleware: ...`, with the PR number.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public API follows the Conventions above and keeps the Go 1.23 floor (no newer stdlib).
- Routing behaviour (what a request serves) does not change unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, comments, table-driven tests).
- Anything the sibling does that the new code should and doesn't is a finding.
- Nesting: a router mounted in a router, inline `With()`/`Group()` muxes sharing the parent
  tree, and `Mount()` of a plain `http.Handler` as well as of a chi router.
- Walk/Routes/Find/Match stay in agreement with what `ServeHTTP` actually serves.
- Walk/Routes changes: diff old vs new output over seeded random routers. Walk already reports
  routes shadowed by a sibling mount, so judge "nothing new reported" against the old output.
- `Mount(P)` reaches its subrouter through the stubs on P and P/ as well as P/*, so overriding
  P/* alone doesn't make the subrouter unreachable.
- Tests that list "every method" build the list from `methodMap`: `TestCustomHTTPMethod`
  registers BOO globally, so a hard-coded list breaks under `-shuffle`.
