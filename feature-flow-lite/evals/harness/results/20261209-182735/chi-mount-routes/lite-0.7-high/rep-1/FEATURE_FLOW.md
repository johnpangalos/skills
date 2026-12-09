# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, plus `middleware/`.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName .`
- Run it: `httptest.NewServer(r)` in a test or a scratch `main` package importing the module

## Conventions

- Router/tree change: code in `mux.go` / `tree.go`; tests in `mux_test.go` (routing behaviour, `testRequest` helper) or `tree_test.go` (tree, `Walk`, `Routes()`), table tests with `t.Run`.
- CHANGELOG.md is not updated per change (releases link to the compare view); no entry needed.
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.

## Standing criteria

- The existing test suite still passes under `-race`; `go vet ./...` and `gofmt -l .` are clean.
- Supported Go versions are those in `.github/workflows/ci.yml` (1.23+); don't use newer stdlib APIs.
- No new dependencies.
- Public API (`Routes`, `Route`, `Walk`, `Router`) keeps its signatures and existing output for unaffected routers.

## Reviewer checklist

- The change follows the patterns around it (naming, table tests, comments); anything the sibling does that the new code should and doesn't is a finding.
- Routing and introspection agree: whatever `ServeHTTP` routes to, `Walk`/`Routes()`/`Find` describe the same way, including under `Route`/`Mount`/`Group`/`With` nesting and inline middlewares.
- Handler values may be uncomparable (`http.HandlerFunc`); never compare handlers with `==`.
- Walk/Routes() changes: diff Walk and Routes() output against the unfixed tree (`git worktree add <scratch>/old HEAD`) over generated routers. Walk has always reported routes an outer mux's more specific pattern shadows; count those only if the change adds them for routers it shouldn't touch. Mount handlers panic when called outside a routed request, so recover per entry in probes.
