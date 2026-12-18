# Feature Flow: chi

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package; stdlib only, no deps.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `t.Parallel()`, table tests), and a row in
  README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link line. No CHANGELOG entry per change (CHANGELOG is written at release).
- A middleware that wraps the ResponseWriter decides for Flush, Hijack, Push and Unwrap whether to
  forward each (see compress.go, wrap_writer.go).

## Standing criteria

- The existing test suite still passes under `-race`, because CI runs `make test` with -race.
- Supports the four most recent Go versions (go.mod says 1.24): no newer stdlib APIs.
- No new dependencies in go.mod, because chi is stdlib-only.
