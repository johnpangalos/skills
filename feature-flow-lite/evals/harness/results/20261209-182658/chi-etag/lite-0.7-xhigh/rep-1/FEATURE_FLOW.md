# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`, Go 1.24+) with an optional `middleware` package.

## Checks

- Full: `make test` (CI: `go clean -testcache`, `go test -race -v .`, `go test -race -v ./middleware`)
- Full: `go test ./...`
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: an `httptest.NewServer(r)` with a `chi.NewRouter()` in a scratch `_test.go` or `main.go`

## Conventions

- New middleware: `middleware/<name>.go` with a godoc comment on the exported func,
  tests in `middleware/<name>_test.go` (package `middleware`, using `chi.NewRouter()` and
  `httptest`), a row in README's "Core middlewares" table (roughly alphabetical) plus its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link definition.
- CHANGELOG.md is written per release (compare links only); features don't add entries.
- Response-writer wrappers follow `compress.go` / `wrap_writer.go`: forward Hijack, Push and
  `Unwrap()`; errors read `chi/middleware: ...`.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, godoc, README row and link).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- A response-writer wrapper: check every capability the wrapped writer can have
  (Flusher, Hijacker, Pusher, `Unwrap()` as seen by `http.NewResponseController`) against
  what the wrapper promises, and check headers changed after `WriteHeader` and 1xx statuses.
- A buffering writer: compare with the unwrapped handler for a hijack after a buffered write, a
  panic under `Recoverer`, and trailers set after `WriteHeader`.
