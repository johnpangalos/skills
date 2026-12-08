# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware`
package; standard library only, no third-party dependencies.

## Checks

- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Full: `go test ./...`
- Full: `make test` (CI: `go test -race -v .` then `go test -race -v ./middleware`)
- Targeted: `go test -race -run 'TestName' ./middleware`
- Run it: no binary; probe with a `zz_*_test.go` file in `middleware/` using `httptest.NewRecorder`
  or `httptest.NewServer` (a real server is needed for 1xx, Flush and Hijack behavior), run
  with `go test -run ZZ ./middleware`.
- The change under review may be a tree object rather than a commit. Probe it with `git archive <tree> | tar -x -C /tmp/dir`; `git worktree add` refuses a tree.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func,
  tests in `middleware/<name>_test.go` (package `middleware`), a row in the README
  "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link line below the table. No CHANGELOG entry (it only links release compares).
- A response-writer wrapper copies `compressResponseWriter` in `middleware/compress.go`:
  Flush, Hijack, Push, Unwrap, and errors worded `chi/middleware: http.X is unavailable on the writer`.

## Standing criteria

- The existing test suite still passes, with `-race`.
- `go vet ./...` is clean and `gofmt -l .` prints nothing.
- No new module dependencies (`go.mod` unchanged).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link
  line); anything the sibling named in FILES does that the new code should and doesn't is a
  finding.
- A response-writer wrapper: diff wrapped vs unwrapped output (status, headers, body) across
  call orders: before and after the first Write, WriteHeader twice, headers set after the
  first Write, Flush, Hijack, and `http.NewResponseController(w)` calls.
- A buffering writer that sends from more than one place (Hijack and finish): make the underlying writer fail, for example a Hijacker that returns an error, and check that nothing goes out twice (one WriteHeader, body not repeated).
- A writer that snapshots or replaces the header map: probe trailers with httptest.NewServer (a declared `Trailer: X` set after the first Write, plus an http.TrailerPrefix key). They must reach the client as they do unwrapped.
