# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware/` package.

## Checks

- Full: `go test ./...` (CI runs `make test`, i.e. `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` (must print nothing)
- Targeted: `go test -run TestName -v .` or `go test -run TestName -v ./middleware`
- Run it: write a `_test.go` using `httptest.NewServer(r)` or `r.ServeHTTP(httptest.NewRecorder(), req)`

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, regression test in `mux_test.go` or `tree_test.go` next to similar tests (table-driven `t.Run` subtests); no CHANGELOG entry per change (CHANGELOG is written at release).
- Middleware feature: `middleware/<name>.go`, tests in `middleware/<name>_test.go`, README middleware table if it's a new middleware.

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Router changes: check nested `Route`/`Mount`, `Group`/`With` inline middlewares, and that `Walk`/`Routes()`, `Match`/`Find` and real request serving agree.
- Tests that expect every method of a catch-all route must build the list from `methodMap`: `mux_test.go` registers `BOO` globally, so a hardcoded list passes alone but fails under `go test .`.
- Never `Mount` a router into itself in a probe: `Walk` recurses forever and exhausts memory.
