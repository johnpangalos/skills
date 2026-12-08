# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5, go 1.24) with a
`middleware` subpackage; standard library only, no third-party dependencies.

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run 'TestName' ./middleware`
- Run it: no server binary; probe with a `_test.go` file in `middleware/` using
  `httptest.NewRecorder` or `httptest.NewServer` with a `chi.NewRouter()` and `r.Use(...)`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func,
  tests in `middleware/<name>_test.go` (package `middleware`, `httptest`), and a row in the
  README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link in the link list below it.
- The README "Core middlewares" table is not strictly alphabetical; new rows go next to the
  closest name (ETag went after [Compress]), and the link list follows the same order.
- CHANGELOG.md is only updated at release time with a compare link; features don't add entries.
- Response-writer wrappers: forward `Unwrap() http.ResponseWriter`; errors are worded
  `chi/middleware: <iface> is unavailable on the writer` (see middleware/compress.go).
- Response-writer wrappers forward every optional interface the sibling forwards (Compress:
  Flush, Hijack, Push); a buffering wrapper may make Flush a no-op but still forwards Push and Hijack.

## Standing criteria

- The existing test suite still passes; `go vet` and gofmt are clean.
- No new dependencies in go.mod.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link,
  tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Wrapping middleware: probe with and without the middleware for the same handler and diff
  status, headers and body for every method and status the change says passes through.
- Buffering writer wrapper (trigger: a no-op or deferred Flush): Flush must still commit the
  header like net/http does (implicit WriteHeader(200) and header snapshot). Probe: Flush, then
  set a header and WriteHeader(500); plain gives 200 without the header, the wrapper must too.
- Buffering writer wrapper (trigger: header snapshot at WriteHeader plus trailer copy): probe
  trailers declared then deleted after Write, and TrailerPrefix trailers, on an httptest.NewServer
  against the plain handler.
- Hand-written quoted-list parser (trigger: an inQuote toggle on `"`): probe a malformed member
  with a stray quote before a valid one (`abc", "b"`); the valid member must still match.
- Hijack in a buffering wrapper (trigger: Hijack after the handler already wrote): compare raw
  bytes on the conn with and without the middleware.
