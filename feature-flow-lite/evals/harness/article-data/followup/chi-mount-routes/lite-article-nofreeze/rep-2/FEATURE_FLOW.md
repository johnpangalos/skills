# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (module github.com/go-chi/chi/v5), standard library only.

## Conventions

- Router/tree fix: code in mux.go or tree.go, table-driven test beside it in mux_test.go or
  tree_test.go; no CHANGELOG entry (releases link to the compare view).
- Middleware: middleware/<name>.go with middleware/<name>_test.go.

## Standing criteria

- The existing test suite passes with -race, because CI runs `make test` that way.
- Code builds on the oldest Go in go.mod (CI matrix starts there), so no newer stdlib APIs.
- Exported behavior is unchanged for callers the request doesn't target, because chi is widely
  imported; check it by diffing output from before and after the change.
