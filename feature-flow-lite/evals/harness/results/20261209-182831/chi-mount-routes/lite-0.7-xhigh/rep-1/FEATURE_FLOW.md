# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, plus `middleware/` package.

## Checks

- Full: `go clean -testcache && go test -race -v .` then `go test -race -v ./middleware` (what
  `make test` runs in CI on Go 1.23–1.26, Linux and Windows); `go vet ./...`; `gofmt -l .`
  prints nothing.
- Targeted: `go test -race -run 'TestName' .` (or `./middleware`).
- Run it: library; probe with a scratch `main` or `zz_redteam_*_test.go` in package `chi`.

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, tests in `mux_test.go` / `tree_test.go`
  (Walk and Routes() tests live in `tree_test.go`), table tests with `t.Run`, plain
  `t.Fatalf` assertions, no third-party test libraries. No per-change CHANGELOG entry.
- New HTTP method or router feature: also README.md and the `Router` interface in `chi.go`.
- Middleware: `middleware/<name>.go` + `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above; no new dependencies in `go.mod`.
- Code supports the oldest Go in the CI matrix (1.23).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the sibling does that the new code should and doesn't is a finding.
- Tree changes: check Mount/Route, inline routers (`With`/`Group`), custom methods
  (`RegisterMethod`) and registration order (before and after a Mount on the same pattern).
- `Walk`, `Routes()`, `Find()` and actual request routing agree for the routes touched.
- `Mount(P)` routes P and P+"/" into the subrouter through stub endpoints even when every
  method on P+"/*" is overridden; don't treat a subrouter as unreachable from the catch-all
  alone.
- Tree/Walk changes: diff Walk output against HEAD over generated routers (nested
  Route/Mount, With/Group, registrations before and after a Mount on P, P/, P/*);
  routers without a collision must match exactly. HEAD already over-reports subroutes
  shadowed by a parent's catch-all override, so judge only newly reported lines.
