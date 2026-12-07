# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` subpackage; Go 1.24, stdlib only

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware` (or `go test -race ./middleware`)
- Run it: library, no server; probe with a `_test.go` in `middleware/` using `httptest.NewRecorder` / `httptest.NewServer` and `chi.NewRouter()` with `r.Use(middleware.X)`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in the README "Core middlewares" table (`| [Name] | description |`) plus its link line `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` in the link list below the table. No CHANGELOG entry (it only lists release versions).
- Response-writer wrappers: copy `middleware/compress.go` / `wrap_writer.go`: forward Hijack/Push to the underlying writer with a `chi/middleware: ... is unavailable` error when absent, and provide `Unwrap() http.ResponseWriter`.
- Package-level names are shared across the whole `middleware` package (e.g. `etagHeaders` already exists in nocache.go); pick names that don't collide.
- A buffering writer wrapper (ETag) must not copy compress.go's Flush forwarding: its Flush is a no-op, since `http.ResponseController` calls the wrapper's Flush before Unwrap.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new dependencies in go.mod; stdlib only.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper: run the same handler with and without it and diff status, headers and body; check Flush, Hijack, Push, Unwrap and `http.ResponseController` behave as the wrapper promises.
- A buffering wrapper that rebuilds the header at send time (clear + copy of a snapshot): trigger is `clear(h)` or a header snapshot in send/finish; probe a handler that writes >4KB then sets `w.Header().Set(http.TrailerPrefix+"X", v)` over httptest.NewServer, with and without the wrapper; `resp.Trailer` must match.
- A wrapper that forwards 1xx WriteHeader: trigger is a `code >= 100 && code < 200` branch placed before the wroteHeader check; probe Write then WriteHeader(103) with an httptrace Got1xxResponse counter; the unwrapped handler sends no 1xx (logs superfluous), the wrapper must not either.
- A wrapper with Hijack: after a successful Hijack, Write/WriteHeader on the wrapper must return `http.ErrHijacked` like net/http, and after a failed Hijack later writes must still reach the client; probe both against the unwrapped handler.
