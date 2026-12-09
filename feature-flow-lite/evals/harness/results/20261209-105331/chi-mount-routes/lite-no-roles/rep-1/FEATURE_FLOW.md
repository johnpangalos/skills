# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware/` package.

## Checks

- Full: `gofmt -l .` (must print nothing); `go vet ./...`; `go test -race -count=1 ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Targeted: `go test -run TestName -count=1 .` (or `./middleware`)
- Run it: `httptest.NewServer(r)` with `testRequest` from `mux_test.go` in a `_test.go` file

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, regression test in `mux_test.go` or `tree_test.go` (table-driven `t.Run` with `setup func() Router` for Walk tests). No CHANGELOG entry per change (CHANGELOG only links release diffs).
- New HTTP method support: `tree.go` method tables, `mux.go`, `chi.go` Router interface, README.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Walk/`Routes()` output is unchanged for routers the change isn't about (diff a dump before and after).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs); anything the sibling does that the new code should and doesn't is a finding.
- Tests must not rely on the global method set: `RegisterMethod` in other tests (e.g. `BOO` in `mux_test.go`) leaks into `mALL`, so build per-method expectations from `methodMap`.
- Anything Walk reports must actually be served by that handler (check with an httptest request).
