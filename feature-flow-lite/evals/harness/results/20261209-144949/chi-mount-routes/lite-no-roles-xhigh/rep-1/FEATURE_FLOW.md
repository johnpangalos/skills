# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, Go 1.23+ (CI matrix 1.23–1.26, Linux and Windows).

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` then `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName .` (router) or `./middleware`
- Run it: build a `chi.NewRouter()` in a test and drive it with `httptest.NewServer` plus `testRequest` from `mux_test.go`

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, regression test in `mux_test.go` or `tree_test.go` as a top-level `TestXxx`, plain `t.Fatalf` (no assertion library), `testRequest` helper for live requests.
- Middleware change: `middleware/<name>.go` plus `middleware/<name>_test.go`.
- CHANGELOG.md is only updated at release time with a compare link; don't add per-change entries.
- New public API (e.g. an HTTP method helper): `chi.go` interface, `mux.go`, README.md.

## Standing criteria

- The existing test suite still passes, with `-race`.
- No new dependencies; stdlib only.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the sibling does that the new code should and doesn't is a finding.
- Routing behavior (which handler serves a request, 404/405, `RoutePattern()`) is unchanged unless the request asks for it.
- Tree changes: try Mount, Route, Group, With and inline middleware, nested routers, and trailing-slash / param / regexp / catch-all patterns, in both registration orders.
- Walk / Routes() changes: diff the output against the pre-change code (`git archive HEAD` into a scratch module renamed e.g. `oldchi`, imported next to the working tree via `replace`) across generated routers; Mount adds hidden stub endpoints on `P` and `P/`, so collisions there are the usual edge.
