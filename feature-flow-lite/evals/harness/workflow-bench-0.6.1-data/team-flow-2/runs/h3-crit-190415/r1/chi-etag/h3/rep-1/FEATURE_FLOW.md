# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` subpackage; stdlib net/http only, no third-party deps.

## Checks

- Full: `go test ./...`
- Full: `go test -race . ./middleware` (what CI's `make test` runs)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library, no binary; probe with an `httptest.NewServer` wrapping a `chi.NewRouter()` in a scratch `zz_*_test.go` file

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. No CHANGELOG entry (it only lists releases).
Response-writer wrappers: forward or deliberately handle Flush, Hijack, Push, io.ReaderFrom and Unwrap the way `middleware/compress.go` / `middleware/wrap_writer.go` do.

## Standing criteria

- The existing test suite still passes, including under `-race`.
- A new public feature follows the Conventions above.
- Minimum Go version is the one in go.mod (1.24); use nothing newer.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper: check Flush, Hijack, Push, ReadFrom, Unwrap and `http.NewResponseController` against what the wrapper promises (buffering vs streaming).
- gofmt-clean and `go vet` clean.
