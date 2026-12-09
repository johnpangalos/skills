# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi`), no external dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run '<TestName>' .`
- Run it: write a `zz_redteam_*_test.go` in package `chi` and run it with `go test -run`

## Conventions

- Router/tree fix: code in `tree.go` or `mux.go`, regression test in `tree_test.go` / `mux_test.go` (plain `testing`, table-driven where several cases, no assertion libraries).
- No new dependencies; package stays stdlib-only.

## Standing criteria

- The existing test suite still passes; `go vet ./...` and `gofmt -l .` are clean.
- A new public feature follows the Conventions above; public API (`Route`, `Routes`, `Walk`) stays backward compatible.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- `Walk` / `Routes()` output for routers without the change's target case is identical to before (compare against `git stash` output on a router using Mount, Route, Group, With, Handle, HandleFunc, NotFound, MethodNotAllowed).
- Tree/Walk changes: probe collisions with a Mount stub on every pattern it writes (`/x`, `/x/`, `/x/*`), registered both before and after the Mount, with Get and with Handle (mALL), and diff Walk/Routes/routing against HEAD in a scratch copy.
- Never compare `http.Handler` values with `==`: `http.HandlerFunc` is a func type and the comparison panics at runtime.
