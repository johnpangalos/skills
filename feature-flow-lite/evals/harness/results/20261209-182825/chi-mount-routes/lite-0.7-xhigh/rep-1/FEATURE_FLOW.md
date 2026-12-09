# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, `go 1.23` floor (CI tests
Go 1.23 to 1.26 on Linux and Windows).

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` then `./middleware`),
  `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run 'TestName' .` (router) or `./middleware`
- Run it: a `_test.go` or scratch `main` that builds a router and drives it with
  `httptest.NewServer` / `httptest.NewRecorder`; `chi.Walk` / `Routes()` for route listings

## Conventions

- Router core change (tree, mux, Walk, Routes): `tree.go` / `mux.go`, tests in `tree_test.go`
  or `mux_test.go` (package `chi`, stdlib `testing`, table-driven with `t.Run` where there are
  several cases).
- New HTTP method: `chi.go` (Router interface), `mux.go`, `tree.go` method tables, test in
  `mux_test.go`.
- Middleware: `middleware/<name>.go` and `middleware/<name>_test.go`.
- CHANGELOG.md only holds per-release compare links; no per-change entry.
- No new module dependencies; no stdlib APIs newer than the `go` directive in go.mod.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Public API (exported names, struct fields, signatures) stays backward compatible.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, tests).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- Routing behaviour and `Walk`/`Routes()` output agree: what Walk reports is served by the
  reported handler, and what is served is reported. Check nested `Route`/`Mount`, `With`,
  `Group`, and registration order (before and after a `Mount` on the same pattern).
  Known pre-existing gap, not a finding for an unrelated change: Walk reports `/a/b/` from
  `Route("/a")` even when a sibling `Route("/a/{id}")` shadows it and the request 404s.
