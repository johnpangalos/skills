# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md. Keep it short. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus the `middleware` subpackage; stdlib only,
no third-party dependencies; minimum Go version from go.mod (currently 1.24).

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, httptest, often through `chi.NewRouter()`),
  a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link in the list below the table (alphabetical-ish order). CHANGELOG.md is only updated at release.
- Response-writer wrappers: forward the optional interfaces the sibling `Compress` writer forwards
  (Flusher, Hijacker, Pusher) unless that contradicts what the wrapper promises, with errors worded
  `chi/middleware: http.Hijacker is unavailable on the writer`.

## Standing criteria

- The existing test suite still passes, under `-race` as CI runs it.
- No new module dependencies (chi is stdlib-only).
- A new public middleware follows the Conventions above.
