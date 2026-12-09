# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Go library: `github.com/go-chi/chi/v5`, a net/http router plus a
stdlib-only `middleware` package. Go 1.24 minimum (CI matrix 1.24.x–1.27.x, ubuntu + windows).

## Checks

- Full:
  - `go test ./...`
  - `go test -race . ./middleware` (what CI's `make test` runs)
  - `go vet ./...`
  - `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer` around a `chi.NewRouter()` in a test or a scratch `main` outside
  the repo; `_examples/` has runnable servers.

## Conventions

- New middleware: `middleware/<name>.go` with a godoc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `httptest`, often via `chi.NewRouter()`),
  a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link in the link list below the table. No CHANGELOG entry (CHANGELOG only links release diffs).
- Response-writer wrappers: compare with `wrap_writer.go` and `compress.go` (1xx pass-through,
  `Flush`, `Hijack`, `Push`, `Unwrap`).
- Standard library only; no new dependencies in go.mod.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- gofmt-clean and `go vet`-clean.

## Reviewer checklist

- The change follows the patterns around it (naming, godoc, README row and link).
- Anything the closest sibling (`compress.go`, `wrap_writer.go` for writers) does that the new
  code should and doesn't is a finding.
- A response-writer wrapper: run the same handler wrapped and unwrapped through a real
  `httptest.NewServer` and diff status, headers, body, trailers, 1xx, Flush and Hijack.
- Buffering writers: a 1xx after the final status, Write after Hijack (`http.ErrHijacked`), and
  headers an outer writer (e.g. Compress) sets during WriteHeader must behave as unwrapped.
