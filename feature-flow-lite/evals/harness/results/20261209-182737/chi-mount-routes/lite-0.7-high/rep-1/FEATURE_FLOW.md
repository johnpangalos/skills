# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), plus `middleware/` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router package then `./middleware`, Go 1.23–1.26 on Linux and Windows); `go vet ./...`; `gofmt -l .` must print nothing
- Targeted: `go test -run TestName .` or `go test ./middleware -run TestName`
- Run it: build a router in a test and drive it with `httptest.NewServer` + `testRequest` (mux_test.go)

## Conventions

- Router/tree fix: code in `mux.go` / `tree.go`, regression test in `tree_test.go` (Walk/Routes, tree internals) or `mux_test.go` (serving behaviour), table tests with `t.Run`, stdlib only (no assertion libraries).
- Middleware: `middleware/<name>.go` with `middleware/<name>_test.go`.
- CHANGELOG.md is only updated at release time with a compare link; don't add per-change entries.

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` clean.
- No new dependencies (chi is stdlib-only).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- Anything the sibling does that the new code should and doesn't is a finding.
- For tree/Walk/Routes changes: compare what `Walk` reports with what the router actually serves (httptest), including `Mount`/`Route` stubs on `/pattern` and `/pattern/`, registration order, and middleware counts; diff `Walk(bigMux())` output before and after.
