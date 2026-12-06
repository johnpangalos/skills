# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only, no dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: library; probe with `httptest.NewRecorder`/`httptest.NewServer` in a scratch `_test.go` file in `middleware/`

## Conventions

- New middleware: `middleware/<name>.go` plus `middleware/<name>_test.go` in package `middleware`; a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line in the link list below it. CHANGELOG.md is only updated at release time; don't touch it.
- Middleware that wraps the ResponseWriter: forward `http.Flusher`, `http.Hijacker`, `http.Pusher` and `Unwrap()` the way `middleware/compress.go` (`compressResponseWriter`) does; pass 1xx informational statuses through like `wrap_writer.go`.

## Standing criteria

- The existing test suite still passes; `go vet ./...` is clean and `gofmt -l .` prints nothing.
- No new dependencies in go.mod; standard library only.
- A new public middleware follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment on the exported identifier, README row and link); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush, Hijack, Push, `http.NewResponseController` and Unwrap through the wrapper, and headers set after the first Write.
- Buffering wrappers: diff the raw wire output against unwrapped for Hijack after a Write (status line and headers must still go out, nothing written after Hijack), headers set under non-canonical keys (`w.Header()["etag"]`), and Content-Type sniffing on `httptest.ResponseRecorder`.
- Tests check behavior; a test that parses Go source (e.g. to check a doc comment) is a finding.
