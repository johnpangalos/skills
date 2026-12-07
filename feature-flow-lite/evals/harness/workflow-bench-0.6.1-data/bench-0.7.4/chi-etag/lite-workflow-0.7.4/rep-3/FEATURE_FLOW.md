# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) plus its `middleware` package; standard library only, Go 1.24.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run 'TestName' ./middleware` (or `go test -race ./middleware`)
- Run it: library, no server; probe with an `httptest.NewServer(r)` or `httptest.NewRecorder()` around a `chi.NewRouter()` that `Use`s the middleware, in a `_test.go` file in `middleware/`.

## Conventions

- New middleware: `middleware/<name>.go` with a godoc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`, plain `testing`, no assertion library), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table, both kept in the table's (roughly alphabetical) order. No CHANGELOG entry (CHANGELOG only links release diffs).
- Response-writer wrappers (Compress, WrapResponseWriter) return errors prefixed `chi/middleware: ` and expose `Unwrap() http.ResponseWriter`.
- No new dependencies in go.mod.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, godoc, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A new package-level identifier must not collide with an existing one in `middleware` (e.g. `etagHeaders` already exists in nocache.go).
- Wrapped writers: check Flush, Hijack, Push, ReadFrom and Unwrap behavior against what the middleware promises (streaming vs buffering).
- Trigger: a middleware reads `r.Header` after `next.ServeHTTP` returns. Inner middleware share the same header map (NoCache deletes If-None-Match/ETag request headers in place), so snapshot request headers before calling next; probe with `r.Use(X, NoCache)` and `r.Use(NoCache, X)`.
- Trigger: a godoc/README sentence on middleware ordering (`must be composed before/after Y`). Probe both `r.Use` orders over httptest; the claim must match what passes.
- Trigger: a buffering writer's Hijack flushes buffered output. Call `http.NewResponseController(w).Hijack()` twice over a real httptest server; the server log must not show `response.Write on hijacked connection`.
- Trigger: a hand-written If-None-Match / quoted-list parser. Test lists where a malformed member (unterminated `"x` or bare `"/`) precedes a valid tag; the valid tag must still match.
