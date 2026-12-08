# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`, go 1.24, standard library only) with a `middleware` subpackage.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` then `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run '<TestName>' ./middleware`
- Run it: library, no binary; probe with an `httptest.NewServer(r)` around a `chi.NewRouter()` that `Use`s the middleware, or a scratch `_test.go` in `middleware/` (see `testRequest` in `middleware/middleware_test.go`).

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. No CHANGELOG entry per feature (CHANGELOG only lists releases).
- No new dependencies in go.mod; standard library only.
- Wrapping a ResponseWriter: see `middleware/compress.go` (compressResponseWriter: Flush, Hijack, Push, Unwrap) and `middleware/wrap_writer.go` (1xx statuses forwarded, first final WriteHeader wins).

## Standing criteria

- The existing test suite still passes; `go vet ./...` is clean; `gofmt -l .` prints nothing.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A ResponseWriter wrapper: probe Flush, Hijack, Push, `http.NewResponseController(w)` and `io.Copy` (ReadFrom) against the wrapper, plus 1xx, repeated WriteHeader and headers set after the first write, and diff against the unwrapped handler.
