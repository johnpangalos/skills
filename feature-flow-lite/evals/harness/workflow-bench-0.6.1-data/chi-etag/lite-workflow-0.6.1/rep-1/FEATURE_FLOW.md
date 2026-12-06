# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`, Go 1.24+, stdlib only)
with a `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: write a probe `_test.go` (or `go run` a scratch main) that mounts the middleware on
  `chi.NewRouter()` and drives it with `httptest.NewRecorder` or `httptest.NewServer`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, table tests with httptest), a row in the
  README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link line. No CHANGELOG entry per feature (it only lists release links).
- Response-writer wrappers: copy `middleware/compress.go` / `wrap_writer.go`: forward
  Flush/Hijack/Push where they don't break the wrapper's promise, provide `Unwrap()`, errors
  prefixed `chi/middleware:`.
- No new dependencies in go.mod.
- A buffering wrapper differs from the streaming sibling on purpose; write each difference (Flush
  no-op, ReadFrom into the buffer, headers taken from the final map) as an APPROVED DIFFERENCES line
  before the build, or the reviewer will flag it as a deviation from the unwrapped handler.

## Standing criteria

- The existing test suite still passes, with `-race`.
- `go vet ./...` passes and the code is gofmt-clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Wrappers of `http.ResponseWriter`: check Flush, Hijack, Push, ReadFrom and Unwrap
  (`http.ResponseController`) behaviour against what the wrapper promises.
- Buffering writers that replay headers at the end (trigger: wrapper holds WriteHeader until the
  handler returns): probe every exit path (200, 304, HEAD) for Trailer handling, for a trailer
  declared after the first Write, and for `Header()["Content-Type"] = nil` (net/http's documented
  way to suppress sniffing), each against the unwrapped handler.
- Writers with a Hijack path (trigger: wrapper records a hijacked flag): after a successful
  Hijack, Write/WriteHeader/Flush must return what net/http returns (`http.ErrHijacked`), not nil.
- Middleware that hashes or rewrites the body (trigger: reads the buffered body bytes): check and
  document its order relative to `Compress`, since a strong validator must differ per Content-Encoding.
