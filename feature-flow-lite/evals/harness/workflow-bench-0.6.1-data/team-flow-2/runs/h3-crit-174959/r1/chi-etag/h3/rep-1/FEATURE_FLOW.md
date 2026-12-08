# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (module github.com/go-chi/chi/v5, go 1.24) with a `middleware` package; stdlib only.

## Checks

- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library, no binary; probe with a `_test.go` in `middleware/` using `httptest.NewServer` (real net/http server) or `httptest.NewRecorder`, run via `go test -run TestProbe -v ./middleware`

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package middleware), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. No CHANGELOG entry (it only links release diffs).
Response-writer wrappers: follow `middleware/wrap_writer.go` and `middleware/compress.go` for which optional interfaces (Flusher, Hijacker, Pusher, io.ReaderFrom, Unwrap) are forwarded.

## Standing criteria

- The existing test suite still passes; no new dependencies in go.mod.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper: every optional interface of the wrapped writer is forwarded or deliberately withheld, and `http.NewResponseController(w)` calls on it behave as the criteria say.
