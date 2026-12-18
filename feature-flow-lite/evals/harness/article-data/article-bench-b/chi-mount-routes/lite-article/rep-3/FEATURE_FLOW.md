# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only; middleware in `middleware/`.

## Conventions

- Router/tree fix or feature: code in mux.go / tree.go, tests in the matching `_test.go` file
  (package `chi`, table tests with `t.Run`, the `testRequest` helper with `httptest.NewServer`).
- Middleware: `middleware/<name>.go` with its `_test.go` next to it.
- CHANGELOG.md only gets an entry per release (links to the compare view), not per change.

## Standing criteria

- The existing test suite passes on every Go version CI tests (1.23 to 1.26), so no stdlib
  APIs newer than go.mod allows.
- No new dependencies; the public API stays backward compatible (v5).
