# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Go library (HTTP router `github.com/go-chi/chi/v5` plus its `middleware` package); stdlib only, no dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` in a test, using `testRequest` from `middleware/middleware_test.go`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is per-release only; no entry per change.
- Go version floor is the `go` line in go.mod (CI matrix tests the four most recent majors); don't use newer stdlib APIs.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- `gofmt -l .` and `go vet ./...` are clean.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README row and link).
- Anything the sibling does that the new code should and doesn't is a finding.
- A middleware that wraps the ResponseWriter: decide for Flush, Hijack, ReadFrom, Unwrap and http.ResponseController each whether it is forwarded, and test it; compare against `wrap_writer.go`.
