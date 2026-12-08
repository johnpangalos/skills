# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a net/http `middleware` package; Go 1.24 minimum (go.mod), CI matrix 1.24-1.27.

## Checks

- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Full: `go test ./...`
- Full: `make test` (what CI runs: `go test -race -v .` then `go test -race -v ./middleware`)
- Targeted: `go test -race -run 'TestName' ./middleware`
- Run it: no server; probe with an `httptest` test (or `go run` a scratch main) that mounts the middleware on `chi.NewRouter()` and sends requests through `httptest.NewRecorder()` or `httptest.NewServer`.

## Conventions

- New middleware: `middleware/<snake_name>.go` in package `middleware` with a doc comment on the exported func; tests in `middleware/<snake_name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion library); a row in README.md "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table.
- CHANGELOG.md is written at release time only; features do not add entries.
- A middleware that wraps the ResponseWriter follows `middleware/compress.go` (`compressResponseWriter`): forwards Flush/Hijack/Push where it can, errors with `chi/middleware: ... is unavailable on the writer`, and has `Unwrap() http.ResponseWriter`.

## Standing criteria

- The existing test suite still passes, under `-race`.
- A new public feature follows the Conventions above.
- Only APIs available in Go 1.24; no new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, README table and link, tests beside the file, doc comment).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A ResponseWriter wrapper: check Flush, Hijack, Unwrap (http.ResponseController) and 1xx WriteHeader against what the wrapper promises.
