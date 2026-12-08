# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package; stdlib only, no third-party dependencies

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware` (or `go test ./middleware`)
- Run it: library, no server; probe with a `httptest.NewServer(chi.NewRouter())` or `httptest.NewRecorder()` in a scratch `_test.go` file in `middleware/`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`, often through `chi.NewRouter()`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. No CHANGELOG entry (CHANGELOG only links release diffs).
- Response-writer wrappers: forward optional interfaces (`http.Flusher`, `http.Hijacker`, `http.Pusher`, `Unwrap()`) the way `middleware/compress.go` (`compressResponseWriter`) and `middleware/wrap_writer.go` do; errors from unavailable interfaces read `chi/middleware: http.Hijacker is unavailable on the writer`.
- Minimum Go is 1.24 (go.mod); code must build on 1.24 through the newest CI version.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper is probed with a real `httptest.NewServer`, not only a recorder: HEAD, Flush, Hijack, multiple writes, WriteHeader called twice, headers set after the first write.
