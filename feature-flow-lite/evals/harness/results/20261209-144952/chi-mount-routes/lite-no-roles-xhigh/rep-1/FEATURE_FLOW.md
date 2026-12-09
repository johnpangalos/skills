# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), root package plus `middleware/`. No
third-party dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`, Go 1.23–1.26, Linux and Windows)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName .` (router) or `./middleware`
- Run it: no app; probe with an `httptest` server or `chi.Walk` in a scratch `zz_redteam_*_test.go` in the package

## Conventions

- Router/tree fix or feature: `mux.go` / `tree.go`, tests in `mux_test.go` / `tree_test.go` (package `chi`, plain `testing`, `httptest` + `testRequest` helper, table tests with `t.Run`).
- Middleware change: `middleware/<name>.go`, tests in `middleware/<name>_test.go`.
- New public API or HTTP method: also a line in `README.md` where the sibling is listed.
- CHANGELOG.md is written per release (links to compare view), not per change; don't add entries.
- Code must stay compatible with the oldest Go in the CI matrix (1.23).

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- No new dependencies in `go.mod`.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the sibling does that the new code should and doesn't is a finding.
- Routing behaviour (which handler serves a request, 404 vs 405, `Allow`, route patterns in the context) is unchanged unless the request asks for it.
- Introspection (`Walk`, `Routes()`, `Match`, `Find`) agrees with what actually serves requests, including across `Mount`, `Route`, `Group` and `With`.
- When diffing `Walk` against live routing, classify as pre-existing: Walk lists a mounted subrouter's routes even when a parent route shadows them (e.g. parent `/{id}` or `/a/*` over a `Mount("/")`), and lists a plain-handler `Mount("/p")` only as `/p/*`, never `/p`.
