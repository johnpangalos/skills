# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of library: Go HTTP router (github.com/go-chi/chi/v5), stdlib only, go 1.24 minimum

## Checks

- Full: `make test` (CI: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go test ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library, no binary; probe with an `httptest` server or recorder in a scratch `_test.go` file, e.g. `go test -race -run TestProbe ./middleware`

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`, often through `chi.NewRouter()` + `r.Use`), a row in the README middleware table (alphabetical-ish, column-aligned) plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table. No CHANGELOG entry per feature (CHANGELOG only links release diffs). No new dependencies.
Response writer wrappers: look at `middleware/compress.go` (`compressResponseWriter`) and `middleware/wrap_writer.go` for which optional interfaces (Flusher, Hijacker, Pusher, io.ReaderFrom, Unwrap) get forwarded and how errors are worded (`chi/middleware: ... is unavailable on the writer`).

Middleware that reads request headers after `next` returns must capture them before calling `next`: inner middleware such as NoCache mutate the shared `r.Header` in place (nocache.go deletes If-None-Match), so a doc comment promising an ordering fix needs a probe through `chi.NewRouter()` with both registered.
Reviewer probe tests (`TestRT...`, `TestProbe...`) stay in scratch copies; the final `<name>_test.go` holds only tests named and worded like the rest of the file.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A wrapper of http.ResponseWriter handles every optional interface (Flusher, Hijacker, Pusher, io.ReaderFrom, Unwrap and http.ResponseController) deliberately; a buffering one never sends bytes early through any of them.
- A buffering writer that snapshots headers at WriteHeader and restores them before the real WriteHeader: compare against an unwrapped `httptest.Server` for trailers declared before the write and changed or deleted after it (a deleted declared trailer must not be sent). Trigger: header snapshot/restore in a ResponseWriter wrapper.
- If-None-Match: `*` must be tested both alone and on multiple header lines / alongside other members, and the result reconciled with the criterion's wording; joining lines with "," and then testing the whole list for `== "*"` misses those. Trigger: conditional-request header parsing.
