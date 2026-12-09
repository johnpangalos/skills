# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware` package; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware` on Go 1.23–1.26, Linux and Windows)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName .` (router) or `./middleware`
- Run it: build a `chi.NewRouter()` in a test and drive it with `httptest`; `Walk`/`Routes()` for route listings

## Conventions

- Router or tree fix: code in `mux.go`/`tree.go`; tests in `mux_test.go` (routing, `testRequest` helper) or `tree_test.go` (tree internals, `Walk`), table-driven with `t.Run` where there are several cases.
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`; README middleware table lists it.
- CHANGELOG.md is only updated at release time with a compare link; don't add entries for individual changes.
- Code must build on the oldest Go in the CI matrix (1.23).

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Routing behaviour (which handler serves a request, `RoutePattern()`, 404/405 and `Allow`) does not change unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the sibling does that the new code should and doesn't is a finding.
- Nested routers: `Route`/`Mount`/`Group`/`With` inside one another, including mounts of plain `http.Handler`s and of sub-routers.
- `Walk`/`Routes()` output for routers the change isn't about stays identical (diff against the previous commit).
- `Mount(P)` registers stub endpoints on `P`, `P/` and `P/*`: probe user routes on each of those before and after `Route`/`Mount`, including `Handle` (every method) on `P/*`. `Walk` lists routes that a sibling route shadows, so a "listed but unreachable" probe hit is only a finding if the entry isn't a user registration.
