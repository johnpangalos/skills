# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware/` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router and middleware packages with `-race`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName .`
- Run it: build a `chi.NewRouter()` in a test and drive it with `httptest`

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, regression test in `mux_test.go` or
  `tree_test.go` (table tests with `t.Run`, plain `t.Fatalf`, no assertion library).
- CHANGELOG.md is only updated at release time; don't add entries per change.

## Standing criteria

- The existing test suite still passes with `-race`.
- No new dependencies; public API unchanged unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, table tests, docs comments).
- Routing behaviour (what serves a request) is unchanged unless the request asks for it.
- Walk/Routes output for routers the request doesn't target is byte-for-byte unchanged.
- Nesting: Route/Mount inside Route/Mount, Group/With inline middlewares.
- Tests must not hard-code the full method list: other tests call `RegisterMethod` (e.g. "BOO")
  on the global method table, so derive the list from `reverseMethodMap` or avoid listing methods.
