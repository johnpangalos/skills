# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName .`
- Run it: write a probe `zz_redteam_*_test.go` in the package and `go test -run` it

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, regression test in `tree_test.go` or `mux_test.go` as a plain `TestXxx` (table-driven with `t.Run` where there are several cases), no new dependencies.
- CHANGELOG.md only links release diffs; no per-change entry.

## Standing criteria

- The existing test suite still passes under `-race`.
- `go vet ./...` clean and `gofmt -l .` empty.
- No change to routing behaviour (`ServeHTTP`, `Match`, `Find`) unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, tests next to siblings).
- `Walk` and `Routes()` output for routers outside the changed case is identical before and after (diff it on `bigMux()` and the `_examples`).
- Mounts and `Route()`s nested inside each other still walk with the right middlewares.
