# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`, Go 1.24+) with a
`middleware` subpackage; standard library only, no third-party dependencies.

## Checks

- Full: `make test` (CI: `go test -race -v .` then `go test -race -v ./middleware`)
- Full: `go test ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library, no server; probe with a `_test.go` file or a scratch `main` that mounts the
  handler on `chi.NewRouter()` and drives it with `httptest.NewRecorder` / `httptest.NewServer`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported identifier, tests in
  `middleware/<name>_test.go` (package `middleware`, `httptest` + `chi.NewRouter()`), and a row
  in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link in the link list below it.
- Response-writer wrappers forward or deliberately handle `http.Flusher`, `http.Hijacker`,
  `http.Pusher`, `io.ReaderFrom` and `Unwrap()` the way `middleware/compress.go` and
  `middleware/wrap_writer.go` do; errors for unavailable interfaces read
  `chi/middleware: http.X is unavailable on the writer`.
- CHANGELOG.md is not updated per change (release entries only).
- A buffering response writer implements `Flush` itself as a no-op (else `http.NewResponseController(w).Flush()` reaches the real writer through `Unwrap`); never copy `compressResponseWriter.Flush` (streams) or `basicWriter.flush` (unchecked `http.Flusher` assertion panics).
- Wrappers pass 1xx (except 101) straight to the underlying writer and keep the first final status, as `basicWriter.WriteHeader` does, and call the underlying `WriteHeader` with the final status so `middleware.Logger` logs it.
- No new dependencies in go.mod.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- `go vet ./...` is clean and `gofmt -l .` prints nothing.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- A new middleware has its README table row and its pkg.go.dev link, and both resolve to the
  exported name.
- A response-writer wrapper: every optional interface the wrapped writer can have
  (Flusher, Hijacker, Pusher, ReaderFrom, Unwrap) is forwarded or handled on purpose, probed
  with a writer that has it and one that doesn't.
- Conditional-request middleware (If-None-Match / If-Match): `*` matches only when a representation exists; probe HEAD to a handler that writes nothing and sets no ETag with `If-None-Match: *`, and diff status/headers/body against the same request without the middleware.
- A buffering writer: probe Flush both by `http.Flusher` assertion and via `http.NewResponseController`, plus Write-then-refused-Hijack (bytes reach the client once), on an `httptest.Server`.
- Every claim in the new doc comment and README row is checked against the code's edge cases (e.g. "`*` matches any 200" vs. a HEAD with no representation).
