# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), router in the root package, middlewares in
`./middleware`, no third-party dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`),
  `go vet ./...`, `gofmt -l .` (must print nothing; CONTRIBUTING asks for `goimports -w .`)
- Targeted: `go test -race -run TestName .` or `go test -race -run TestName ./middleware`
- Run it: no app; exercise the router through `httptest.NewServer(r)` and the `testRequest`
  helper in `mux_test.go`, or `chi.Walk` / `r.Routes()` for the route listing.

## Conventions

- Router or tree fix: code in `mux.go` / `tree.go`, regression test in `mux_test.go` (serving
  behaviour) or `tree_test.go` (tree, `Walk`, `Routes()`), table-driven with `t.Run` where there
  are several cases. No CHANGELOG entry per change; CHANGELOG only gets release summaries.
- New HTTP method: `tree.go` method tables, `mux.go` helper, `chi.go` Router interface, README.
- New middleware or middleware change: `middleware/<name>.go`, tests in
  `middleware/<name>_test.go`, README middleware table when it's a new one.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- Anything that changes what `Walk` / `Routes()` report keeps their output unchanged for
  routers the change isn't about.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the closest
  sibling does that the new code should and doesn't is a finding.
- Routing changes: check `Route`/`Mount`/`Group`/`With` nested inside each other, registration
  order (before and after a `Mount`), trailing-slash variants, and that `Walk`, `Routes()`,
  `Find` and actual serving agree on the same router.
- Known, pre-existing: `Walk` reports a subrouter route even when a parent-router route on the
  same full path shadows it at serving time (`r.Route("/a", …Get("/b"))` + `r.Get("/a/b")`
  reports `GET /a/b` twice). Soundness probes must exclude that shape or they'll flag it.
