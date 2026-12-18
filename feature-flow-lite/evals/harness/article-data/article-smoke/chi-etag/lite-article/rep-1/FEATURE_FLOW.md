# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, plus the `middleware` package.

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
`middleware/<name>_test.go` (package `middleware`, `t.Parallel()`, httptest), a row in the
README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
link. CHANGELOG.md is only updated at release time, not per change.

## Standing criteria

- The existing test suite still passes under `-race` (CI runs `make test`).
- A new public feature follows the Conventions above.
- No new module dependencies; code works on the Go versions in the CI matrix (min from go.mod).
