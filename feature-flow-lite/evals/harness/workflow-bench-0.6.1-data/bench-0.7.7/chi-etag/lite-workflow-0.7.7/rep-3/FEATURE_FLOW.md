# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware`
package; standard library only, Go 1.24+.

## Checks

- Full: `go test ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Full: `make test` (what CI runs: `go test -race -v .` and `go test -race -v ./middleware`)
- Targeted: `go test -race -run 'TestName' ./middleware` (or `go test -race .` for the router)
- Run it: library, no server; probe with `httptest.NewRecorder()` / `httptest.NewServer` around a
  `chi.NewRouter()` that `r.Use(...)`s the middleware, in a scratch `_test.go` in the package.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `httptest` + `chi.NewRouter()`), a row in
  README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link line below the table. No CHANGELOG entry (release notes only link to compare views).
- A middleware that wraps the ResponseWriter follows `middleware/compress.go`'s
  `compressResponseWriter`: forwards Flush, Hijack, Push and Unwrap (errors with
  "chi/middleware: ... is unavailable on the writer" when the underlying writer lacks one).
- No new dependencies in go.mod.
- A buffering ResponseWriter wrapper (body held until the handler returns) must not forward
  Flush before the final status is known; Hijack/Push/Unwrap still forward like compress.go.

## Standing criteria

- The existing test suite still passes, race detector on.
- A new public feature follows the Conventions above.
- gofmt-clean and `go vet` clean.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link,
  tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A ResponseWriter wrapper: differential-test it against the bare writer (status, headers, body,
  Flush, Hijack, http.NewResponseController) for every case the request didn't change on purpose.
- A wrapper that re-creates net/http's Content-Type sniffing: trigger is a `DetectContentType`
  call in the diff. Probe against the bare writer with Content-Encoding set, Transfer-Encoding
  set, and `Header()["Content-Type"] = nil`; net/http sniffs in none of these.
- A wrapper that sets Content-Length or other framing headers itself (e.g. on HEAD): probe with a
  body over net/http's 2048-byte buffer, not just a short one, and compare with the bare writer.
- A hand-written header list parser (If-None-Match, Accept, ...): each "malformed member" branch
  needs its own test (trailing junk after a quoted tag, unterminated quote, lowercase `w/`); a
  mutation that drops a branch must fail a test.
