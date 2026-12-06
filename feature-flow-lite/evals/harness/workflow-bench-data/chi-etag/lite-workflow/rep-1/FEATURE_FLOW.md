# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`, Go 1.24+) with an
optional `middleware` package; standard library only, no third-party dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"` (gofmt must list no files)
- Targeted: `go test -race -run 'TestName' ./middleware` (or `go test -race .` for the router)
- Run it: library, no server; probe with an `httptest.NewServer` or `httptest.NewRecorder` around a `chi.NewRouter()` using the middleware, in a scratch `_test.go` file under `middleware/`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion
  libraries), and a row in the README "Core middlewares" table plus its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line in the link
  list below the table. CHANGELOG.md is not updated per change.
- A middleware that wraps the ResponseWriter follows `middleware/compress.go`: forwards
  `http.Flusher`, `http.Hijacker`, `http.Pusher` and has `Unwrap() http.ResponseWriter`;
  unavailable interfaces return errors worded `chi/middleware: http.X is unavailable on the writer`.
- README "Core middlewares" rows are padded so every line of the table is exactly 100 characters wide; a new row keeps that width.
- A middleware that buffers the response (instead of streaming like compress.go) keeps its own no-op `Flush`, snapshots headers at the first WriteHeader/Write, swallows a second final WriteHeader, forwards 1xx like `wrap_writer.go`, and still delivers trailers.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, README table row and link, doc comment,
  tests next to the code); anything the sibling named in FILES does that the new code should
  and doesn't is a finding.
- A wrapping ResponseWriter keeps the optional interfaces the sibling forwards (Flusher,
  Hijacker, Pusher, Unwrap for `http.ResponseController`), and works with `http.ResponseController`.
- Trigger: a ResponseWriter wrapper that defers or buffers WriteHeader. Check: `WriteHeader(99)`, `WriteHeader(1000)` and `WriteHeader(0)` panic or behave at the call exactly as the unwrapped writer does (net/http `checkWriteHeaderCode`), not later in the middleware after the handler returns.
- Trigger: a middleware that turns a response into 304 Not Modified. Check: headers removed match net/http `writeNotModified` (Content-Type, Content-Length, Content-Encoding, and Last-Modified when an ETag is present).
