# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` package; Go 1.24+, no third-party dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run '<TestName>' ./middleware`
- Run it: library, no binary; probe with an `httptest.NewServer(handler)` or `httptest.NewRecorder()` in a scratch `_test.go` file in `middleware/`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. No per-feature CHANGELOG entry (CHANGELOG.md only lists releases).
- Response-writer wrappers (see `middleware/compress.go`, `middleware/wrap_writer.go`): handle Flush, Hijack, Push and Unwrap explicitly; errors read `chi/middleware: http.Hijacker is unavailable on the writer`.
- No new dependencies in go.mod; standard library only.

## Standing criteria

- The existing test suite still passes, under `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, README table row and link, doc comment, tests next to the code); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper: every optional interface of the wrapped writer (http.Flusher, http.Hijacker, http.Pusher, io.ReaderFrom, Unwrap for http.ResponseController) is forwarded or deliberately handled; probe each through both a type assertion and `http.NewResponseController`.
- Probes use a real `httptest.NewServer` as well as `httptest.NewRecorder`, since the recorder hides net/http behavior (HEAD bodies, 1xx, Content-Length, ErrBodyNotAllowed).
