# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only.

## Checks

- Full: `gofmt -l .` (must print nothing); `go vet ./...`; `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware` on Go 1.24–1.27, Linux and Windows)
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: write a probe as a `_test.go` file in `middleware/` (or a scratch `main` using `httptest`), run with `go test -run <Probe> ./middleware`, delete it afterwards.

## Conventions

- New middleware: `middleware/<snake_name>.go` with a doc comment on the exported func, tests in `middleware/<snake_name>_test.go` (package `middleware`, table-driven, `httptest`); a row in README.md's "Core middlewares" table (alphabetical-ish) plus a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it. No CHANGELOG entry (it only links release diffs).
- Response-writer wrappers: look at `middleware/compress.go` (`compressResponseWriter`) and `wrap_writer.go` for which optional interfaces (Flusher, Hijacker, Pusher, Unwrap, ReadFrom) to handle.

## Standing criteria

- The existing test suite still passes; no new dependencies (stdlib only, go.mod unchanged).
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet` clean.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Wrappers: probe each optional interface (Flush, Hijack, Push, Unwrap via `http.NewResponseController`, `io.Copy`/ReadFrom) before and after the first write.
- Buffering wrappers that replace the header map: probe HTTP trailers (`Trailer:` declared, value set after the body, plus `http.TrailerPrefix` keys) over a real `httptest.NewServer` against the unwrapped handler.
- Header-list parsers: parse each header line separately (never join lines), and probe malformed members next to valid ones (a stray `"` must not hide or forge a match).
