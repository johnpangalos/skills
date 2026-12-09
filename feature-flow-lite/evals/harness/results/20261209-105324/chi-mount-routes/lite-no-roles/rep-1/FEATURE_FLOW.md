# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` then `./middleware`);
  `go vet ./...`; `gofmt -l .` must print nothing
- Targeted: `go test -race -run TestName .`
- Run it: library; probe with a throwaway `zz_redteam_*_test.go` in the package

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`; tests in `mux_test.go` / `tree_test.go`,
  table-driven with `t.Run`, stdlib `testing` only (no assertion libraries).
- CHANGELOG.md is written at release time only; don't add per-change entries.

## Standing criteria

- The existing test suite still passes under `-race`.
- No new dependencies; public API unchanged unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, table-driven tests, doc comments).
- Routing behaviour (`ServeHTTP`, `Match`, `Find`) is unchanged by introspection fixes.
- `Routes()` / `Walk` output for routers without the targeted case is byte-for-byte the same.
