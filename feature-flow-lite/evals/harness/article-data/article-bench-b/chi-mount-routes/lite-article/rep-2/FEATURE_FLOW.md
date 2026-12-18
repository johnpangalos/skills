# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5), stdlib only.

## Conventions

- Router change: mux.go / tree.go, tests in mux_test.go or tree_test.go, README if public API changes.
- Middleware change: middleware/<name>.go with middleware/<name>_test.go.
- CHANGELOG.md is only written at release time; changes don't add entries.

## Standing criteria

- The existing test suite still passes under `go test -race` (CI runs it on Go 1.23–1.26).
- No new module dependencies.
- `RegisterMethod` mutates global method tables; tests that enumerate methods must tolerate it.
