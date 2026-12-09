# Feature Flow: chi

## Kind

Existing codebase of a Go library (HTTP router + `middleware` package), stdlib only, go 1.24.

## Checks

- Full: `go test -race ./...`, `go vet ./...`, `test -z "$(gofmt -l .)"` (CI runs `make test` = `go test -race -v .` and `./middleware` on Go 1.24–1.27, Linux and Windows)
- Targeted: `go test -race ./middleware -run <TestName>`
- Run it: write a `httptest` test in `middleware/` (package `middleware`), or a small `main` under a scratch dir importing `github.com/go-chi/chi/v5/middleware`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`), a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. No CHANGELOG entry (it only links release diffs). No new dependencies.
- Response-writer wrappers: forward the optional interfaces `http.Flusher`, `http.Hijacker`, `http.Pusher`, and provide `Unwrap() http.ResponseWriter` (see `compress.go`, `wrap_writer.go`); a buffering wrapper decides each against what it promises instead.

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above.
- Code compiles on the oldest supported Go in go.mod (no newer stdlib APIs).

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Wrappers: probe Flush / Hijack / `http.NewResponseController` from inside the handler and check they behave as the criteria say.
- Buffering wrappers: diff wire bytes against plain net/http (raw conn) for trailers set after the body, 101 then Hijack, Hijack after a buffered write, Write after Hijack, and 1xx after the final status.
