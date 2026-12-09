# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` package; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race ./middleware -run <TestName>`
- Run it: write a `zz_redteam_*_test.go` in `middleware/` using `httptest.NewRecorder` / `httptest.NewServer`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go`, a row in the README "Core middlewares" table (alphabetical-ish) plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link definition below the table. CHANGELOG.md is not updated per change.
- Response-writer wrappers: look at `compress.go` (Flush/Hijack/Push/Unwrap forwarding) and `wrap_writer.go`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new dependencies (stdlib only).

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README row and link); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush, Hijack, Push, `http.ResponseController`, and `io.Copy`/ReadFrom through the wrapper, and headers changed after the first Write.
- Buffering response writers: compare on the wire against a plain handler for Content-Type sniffing across several small Writes, trailers (declared before and after the first Write, and `http.TrailerPrefix`, small and chunked bodies; never leaked as headers), and Hijack after a buffered Write (what was written must still go out first).
