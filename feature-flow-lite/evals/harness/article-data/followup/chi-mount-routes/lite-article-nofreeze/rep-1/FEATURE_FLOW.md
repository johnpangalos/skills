# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, supports the last four Go releases.

## Conventions

- Router/tree change: `mux.go` or `tree.go`, table-driven test in `mux_test.go` / `tree_test.go`
  beside its siblings; README only when public API or behavior users configure changes.
- New middleware: `middleware/<name>.go` + `middleware/<name>_test.go`, README middleware table.
- CHANGELOG.md is only updated at release time; don't add entries per change.

## Standing criteria

- The existing test suite passes on `go test -race ./...`, `go vet ./...` and gofmt, because CI
  and maintainers require all three.
- No new dependencies; go.mod stays stdlib-only, because chi promises zero deps.
- Exported API stays backward compatible within v5.
