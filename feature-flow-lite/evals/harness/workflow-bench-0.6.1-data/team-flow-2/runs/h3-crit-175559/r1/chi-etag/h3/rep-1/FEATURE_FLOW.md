# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5), stdlib only, Go 1.24+

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: write a `_test.go` probe using `httptest.NewRecorder` / `httptest.NewServer` with `chi.NewRouter()` and the middleware under test, then `go test -run Probe ./middleware`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. No CHANGELOG entry (it only links release diffs).
- No external dependencies: go.mod stays without a require block (README: "plain ol' Go stdlib + net/http").
- Response-writer wrappers: forward the optional interfaces the way `middleware/compress.go` and `middleware/wrap_writer.go` do (Flush, Hijack, Push, ReadFrom, Unwrap), or decide each against what the wrapper promises.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link, tests next to the code); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A wrapped ResponseWriter: probe Flush, Hijack, Push, ReadFrom, `http.NewResponseController(w).Flush()`, 1xx WriteHeader and a second WriteHeader, against the unwrapped writer.
