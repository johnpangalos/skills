# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5), stdlib only, no external dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run '<TestName>' .`
- Run it: write a `zz_redteam_*_test.go` in package `chi` and run it with `go test -run`.

## Conventions

- Router/tree fix: code in `tree.go` / `mux.go`, tests in `tree_test.go` / `mux_test.go` (package `chi`, plain `testing`, table tests with `t.Run`, no assertion libraries). CHANGELOG.md is release-only; no per-change entry.
- Mux feature: also `chi.go` (Router interface) and README.md when user-facing.

## Standing criteria

- The existing test suite still passes; `go vet ./...` is clean and `gofmt -l .` prints nothing.
- No new dependencies; no change to exported API unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Route introspection (`Routes()`, `Walk`) must match what actually serves requests: for each reported method+pattern, a request routes to that handler; nothing that routes is missing.
- Walk/Routes changes: sweep random routers that mix parent routes on M, M+"/", M+"/*" (Get and Handle) with subrouters containing "/", "/{id}" and "/*", plus root mounts; diff against HEAD for collision-free routers.
