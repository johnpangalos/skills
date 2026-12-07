# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package; Go 1.24, no third-party dependencies.

## Checks

- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Full: `go test ./...`
- Full: `go test -race . ./middleware` (what CI's `make test` runs)
- Targeted: `go test -race -run 'TestName' ./middleware` (or `go test ./middleware`)
- Run it: library, no binary; probe with a `_test.go` file in `middleware/` using `httptest.NewServer(r)` with a `chi.NewRouter()` and the `testRequest` helper in `middleware/middleware_test.go`, or `httptest.NewRecorder()`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion libraries), one row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it. No CHANGELOG entry per feature (CHANGELOG only lists releases).
- Response-writer wrappers: follow `middleware/compress.go` (compressResponseWriter): implement Flush, Hijack, Push and Unwrap; error text `chi/middleware: http.Hijacker is unavailable on the writer`.
- Package-level identifiers share one namespace across `middleware/*.go` (e.g. `etagHeaders` already exists in nocache.go).

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes; no new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper: probe Flush, Hijack, Push, Unwrap and `http.NewResponseController` through it, before and after the first write, and diff status, headers and body against the unwrapped handler.
- A wrapper that holds or defers WriteHeader: trigger is a held/started flag; probe Flush (direct and `http.NewResponseController`) before any Write/WriteHeader, then `Header().Set` + `WriteHeader(404)`; unwrapped net/http commits 200 and snapshots headers at that Flush.
- A wrapper that treats the first WriteHeader as final: probe `WriteHeader(103)` then `WriteHeader(200)` + body; 1xx codes are informational and must not commit the status or skip the wrapper's 200 handling.
- A wrapper that snapshots and restores headers: probe trailers both ways, declared via `Trailer` and with `http.TrailerPrefix`, set before the first write and changed or deleted after it; diff the raw chunked tail against the unwrapped handler.
