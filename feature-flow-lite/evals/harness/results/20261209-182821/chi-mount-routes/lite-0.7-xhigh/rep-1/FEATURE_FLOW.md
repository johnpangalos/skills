# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), root package plus `middleware/`.

## Checks

- Full: `go clean -testcache && go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName .` (router) or `go test -race -run TestName ./middleware`
- Run it: no binary; probe with a scratch `package main` outside the repo that imports the
  working tree via a `replace github.com/go-chi/chi/v5 => <repo>` directive, or a
  `zz_redteam_*_test.go` file in the package, deleted afterwards.

## Conventions

- Router fix or feature (mux.go, tree.go, chi.go): tests in `mux_test.go` (routing, serving via
  `httptest` + `testRequest`) or `tree_test.go` (tree, `Walk`, `Routes()`); table tests with
  `name`/`setup` fields and `t.Run`; README only when public API or behaviour docs change.
- New HTTP method: `tree.go` method maps, `chi.go` Router interface, `mux.go`, README method list.
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`; README middleware table.
- CHANGELOG.md is written at release time only; don't add entries per change.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- Public API stays backward compatible (chi is v5; no exported signature changes).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the closest
  sibling does that the new code should and doesn't is a finding.
- Nested routers: anything that touches routing, `Walk` or `Routes()` is checked with a router
  mounted in a router (at least two levels) and with `Route`, `Mount`, `Group`, `With`.
- `Walk`/`Routes()` output for routers the change doesn't target is unchanged (diff old vs new).
- `Walk` already reports routes that can't be reached when a parent's `{param}` route shadows a
  mount (e.g. `Mount("/a/", s)` next to `Route("/a/{id}", ...)`), so a "reported but 404"
  probe result counts only if the old code doesn't show the same thing for the same router.
