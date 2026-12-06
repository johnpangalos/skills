# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5, Go 1.24+, stdlib only)

## Checks

- Full: `make test` (CI: `go test -race -v .` then `go test -race -v ./middleware`)
- Full: `go test ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: no server; probe with an `httptest` program or test that mounts the middleware on `chi.NewRouter()` and sends requests through `httptest.NewServer` (or `httptest.NewRecorder`)

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion libraries), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below it. No CHANGELOG entry (releases link to the compare view). No new dependencies in go.mod.
Middleware that wraps the ResponseWriter: copy `middleware/compress.go` (`compressResponseWriter`): forward Flush, Hijack, Push and Unwrap, and return a `chi/middleware: ... is unavailable on the writer` error when the underlying writer lacks one.

## Standing criteria

- The existing test suite still passes, and `go vet ./...` and `gofmt -l .` are clean.
- A new public feature follows the Conventions above.
- No new module dependencies; the code builds on the oldest Go in go.mod (1.24).

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A wrapped ResponseWriter forwards Flush, Hijack, Push and Unwrap the way `compress.go` does, and `http.NewResponseController` still reaches the underlying writer through Unwrap.
