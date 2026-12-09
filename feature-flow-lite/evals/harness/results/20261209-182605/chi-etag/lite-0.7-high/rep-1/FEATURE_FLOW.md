# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its
`middleware` package; standard library only, no third-party dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` with a `chi.NewRouter()` in a test or a scratch `main`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `httptest` server or recorder; the
  `testRequest` helper lives in `middleware_test.go`), a row in the README "Core middlewares"
  table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link.
- CHANGELOG.md only lists release links; no entry per change.
- Response writer wrappers forward Flush/Hijack/Push and expose `Unwrap()`; informational
  1xx statuses other than 101 are not final (see `wrap_writer.go`).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link).
- Anything the closest sibling middleware does that the new code should and doesn't is a
  finding (e.g. a writer wrapper that drops Flush, Hijack or Unwrap).
- A wrapper that buffers: Flush must not send buffered bytes early; a panic in the handler
  must not commit a partial response; headers set after the first write behave as without it.
- A buffering writer's Hijack after WriteHeader(200) must still send that status line and
  headers first, as net/http does; check it with a raw-TCP diff against the plain handler.
