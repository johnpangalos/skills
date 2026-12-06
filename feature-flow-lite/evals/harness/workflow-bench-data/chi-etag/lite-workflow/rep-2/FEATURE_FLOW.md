# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`, minimum Go 1.24,
stdlib only) with an optional `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`, on Go 1.24 to 1.27, Linux and Windows)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"` (gofmt must list no files)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library, no binary; probe with a scratch `_test.go` file in `middleware/` using `httptest.NewServer` / `httptest.NewRecorder` (the `testRequest` helper is in `middleware/middleware_test.go`), run with the targeted command, then delete it.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, httptest + chi router, helpers from `middleware_test.go`), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link in the link list below it. No CHANGELOG entry (CHANGELOG.md only links release diffs).
- Response writer wrappers: forward `http.Flusher`, `http.Hijacker`, `http.Pusher` and `Unwrap()` the way `compressResponseWriter` in `middleware/compress.go` does; errors are `errors.New("chi/middleware: ...")`.
- No new dependencies: go.mod has none and stays that way.
- README "Core middlewares" table row and its link line go in alphabetical position among their neighbours (e.g. `[ETag]` before `[GetHead]`), not appended after the sibling.

## Standing criteria

- The existing test suite still passes, under `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes; nothing uses an API newer than Go 1.24.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link, tests next to the code); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response writer wrapper: every optional interface (`http.Flusher`, `http.Hijacker`, `http.Pusher`, `io.ReaderFrom`, `Unwrap` for `http.ResponseController`) either forwards or is deliberately handled; none bypasses what the wrapper promises (buffering, status capture).
- Run the new tests under `-race`, and run them on composition with other middleware in this package (Compress, GetHead, Recoverer) where it applies.
- A buffering wrapper that changes the response (304, stripped headers): check the result under `httptest.NewRecorder` as well as a real server. net/http snapshots headers at WriteHeader but the recorder reads the live map, so any header restore after WriteHeader leaks into the recorder result, and a real-server-only test can't fail.
- A buffering wrapper that sniffs Content-Type itself: compare against the unwrapped handler for both orders, Write-first and WriteHeader-then-Write, since net/http sniffs only in the first case on the recorder.
- A wrapper that sends buffered output from inside Hijack: if the underlying Hijack fails, the deferred send must not write the status and body a second time.
