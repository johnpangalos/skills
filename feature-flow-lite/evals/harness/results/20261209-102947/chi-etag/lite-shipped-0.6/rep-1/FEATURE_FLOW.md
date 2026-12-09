# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` package; standard library only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: write an `httptest` server or `httptest.NewRecorder` probe in a `zz_redteam_*_test.go` file in `middleware/`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion libs), a row in the README "Core middlewares" table in alphabetical order plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is not updated per change.
- Response-writer wrappers: see `middleware/wrap_writer.go` and `middleware/compress.go` for how Flush, Hijack, Push, ReadFrom and Unwrap are handled.

## Standing criteria

- The existing test suite still passes; `go vet ./...` clean; `gofmt -l .` prints nothing.
- No new dependencies in go.mod.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush, Hijack, Push, ReadFrom and `http.NewResponseController` through the wrapper.
- Buffering writers (trigger: the wrapper holds the body or headers until the handler returns): over a real `httptest.Server`, compare wrapped vs unwrapped for trailers set after the write (declared `Trailer:` and `http.TrailerPrefix` keys; check the header block, `resp.Trailer` and framing), headers an outer middleware sets after `next` returns with an empty body, and handler headers set under a non-canonical key (`w.Header()["ETag"]`).
