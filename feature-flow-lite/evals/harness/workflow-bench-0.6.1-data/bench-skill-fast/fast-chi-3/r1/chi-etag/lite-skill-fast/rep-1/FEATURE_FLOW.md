# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only.

## Checks

- Full: `go test -race ./...`, `go vet ./...`, `test -z "$(gofmt -l .)"` (CI runs `make test`, i.e. `go test -race -v .` and `./middleware`, on Linux and Windows, Go 1.24+)
- Targeted: `go test -race -run TestX ./middleware`
- Run it: `httptest.NewRecorder` / `httptest.NewServer` with `chi.NewRouter()` and `r.Use(middleware.X)`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README.md's "Core middlewares" table (alphabetical-ish) plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. CHANGELOG.md is release-only; no entry per change.
- Response-writer wrappers: forward `http.Flusher`, `http.Hijacker`, `http.Pusher` and `Unwrap()` as `compress.go` does, returning `errors.New("chi/middleware: http.X is unavailable on the writer")` when the underlying writer lacks it — unless the wrapper buffers, in which case nothing may commit buffered output early.
- No new dependencies; must build with Go 1.24.

## Standing criteria

- The existing test suite still passes under `-race`; `go vet ./...` clean; `gofmt -l .` empty.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe through `httptest.NewServer` (real connection), not only `httptest.NewRecorder`, including Flush, Hijack, `http.NewResponseController`, and `io.Copy` (ReadFrom).
- Buffering writers: compare against plain net/http for trailers (declared `Trailer:` and `http.TrailerPrefix`), Hijack after a Write, HEAD Content-Length/Content-Type, and If-None-Match/list parsing with junk after a valid member.
