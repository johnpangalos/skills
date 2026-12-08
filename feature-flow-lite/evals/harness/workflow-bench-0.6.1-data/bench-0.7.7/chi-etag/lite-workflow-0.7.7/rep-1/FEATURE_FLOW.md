# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package; Go 1.24, standard library only.

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run 'TestName' ./middleware`
- Run it: no binary; probe with a `_test.go` file in `middleware/` (package `middleware`) using `httptest.NewRecorder`/`httptest.NewServer` and `chi.NewRouter()`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in the README "Core middlewares" table (alphabetical-ish, `| [Name] | description |`) plus its link reference `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` in the block below the table.
- Response-writer wrappers: forward or deliberately handle `http.Flusher`, `http.Hijacker`, `http.Pusher`, `io.ReaderFrom` and expose `Unwrap() http.ResponseWriter` (see `middleware/compress.go`, `middleware/wrap_writer.go`); errors read `chi/middleware: ...`.
- No new dependencies in go.mod; no CHANGELOG entry per feature (CHANGELOG is written at release).

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Package-level identifiers must not collide with existing ones in `middleware` (e.g. `etagHeaders` in nocache.go).
- Middleware that acts on request headers after `next.ServeHTTP` returns (e.g. ETag reading If-None-Match): trigger is `r.Header` read after the handler call; probe a handler (or inner `NoCache`) that does `r.Header.Del(...)` and check the result. Read request headers before calling next, because NoCache and handlers mutate the shared `r.Header` map.
- List-valued request headers (If-None-Match, If-Match): trigger is a per-line loop over `r.Header.Values(...)`; probe with two separate header lines (e.g. `"zzz"` then `*`) and check they act as one combined list, so a wildcard counts only when it is the whole combined value.
- A doc comment that prescribes middleware ordering ("X must run after Y") needs a test that builds that exact chi chain with `r.Use`; untested ordering claims have been wrong here.
