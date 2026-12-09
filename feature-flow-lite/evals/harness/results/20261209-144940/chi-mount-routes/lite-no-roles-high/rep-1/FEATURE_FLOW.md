# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware/` package; no deps.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`),
  `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName .` or `go test -race ./middleware -run TestName`
- Run it: tests drive the router through `httptest.NewServer` and the repo's `testRequest`
  helper; `_examples/` hold runnable servers.

## Conventions

- Router/tree change: code in `mux.go` / `tree.go`, tests in `mux_test.go` / `tree_test.go`
  (table-driven `t.Run` or `httptest` + `testRequest`); README only for user-visible API.
  Don't hard-code the method list in tests: other tests `RegisterMethod` globally (e.g. BOO),
  so derive it from a reference router.
- Middleware change: `middleware/<name>.go` with `middleware/<name>_test.go`.
- CHANGELOG.md is only touched at release time; PRs don't add entries.

## Standing criteria

- The existing test suite still passes under `-race`; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above.
- Routing behaviour (`ServeHTTP`, `Match`, `Find`) doesn't change unless the request asks.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the closest sibling (another middleware, another Router method) does that the new
  code should and doesn't is a finding.
- Router changes: nest it — a Route inside Route, a Mount of a plain http.Handler, a Mount of
  a Mux, With/Group around them — and check `Walk`, `Routes()` and serving agree.
