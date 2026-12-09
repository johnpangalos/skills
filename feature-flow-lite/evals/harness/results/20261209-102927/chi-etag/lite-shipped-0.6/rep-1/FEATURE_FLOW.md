# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its `middleware` package; Go 1.24+, stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race ./middleware -run <TestName>`
- Run it: `go test` with `httptest.NewRecorder` / `httptest.NewServer` around `chi.NewRouter()`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, table tests with `httptest`), a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is not updated per change.
- Response-writer wrappers: forward or deliberately handle `http.Flusher`, `http.Hijacker`, `http.Pusher`, `io.ReaderFrom`, and provide `Unwrap() http.ResponseWriter` (see `compress.go`, `wrap_writer.go`).
- No new dependencies in go.mod.

## Standing criteria

- The existing test suite still passes; `go vet ./...` and gofmt are clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table + link line).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush/Hijack/ReadFrom/Unwrap, headers set after first write, WriteHeader called twice, Write without WriteHeader.
- Buffering or header-snapshotting wrappers: over a real httptest.NewServer, compare against the unwrapped handler for trailers set after the body (`Trailer:` declared and `http.TrailerPrefix`) and for a 1xx written after the final status (raw wire).
