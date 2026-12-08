# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package; Go 1.24+, stdlib only.

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware` (or `go test -race .` for the router)
- Run it: library, no binary; probe with a `httptest.NewServer` over a `chi.NewRouter()` in a scratch `zz_*_test.go` file in the package under test.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `net/http/httptest`), a row in the README "chi/middleware Handler" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it.
- Response-writer wrappers: forward optional interfaces the way `middleware/compress.go` does (Flush, Hijack, Push, Unwrap), unless the wrapper buffers.
- No new dependencies (README: "No external dependencies - plain ol' Go stdlib + net/http"). CHANGELOG.md is not updated per change.
- Buffering response-writer wrappers expose WriteString and ReadFrom that route through their own Write (io.Copy via struct{io.Writer}{w} to avoid recursion), so io.Copy and ResponseController cannot send held bytes early.
- A middleware that changes response bytes keeps a differential test: the same handler served with and without it over httptest.NewServer, comparing status, headers, body and trailers, with the approved differences listed in the test.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public middleware follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, README table row and link, doc comment, tests next to the code); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Wrapped response writers: Flush, Hijack, Push, Unwrap and io.ReaderFrom behave as the sibling's do, or as the buffering promise requires.
- Package-level names are not redeclared (e.g. `etagHeaders` already exists in nocache.go).
- Wrapper that holds a response (trigger: bytes.Buffer field in a ResponseWriter wrapper). It commits what it holds before Hijack and in a defer on panic (probe: handler writes then hijacks / writes then panics under Recoverer, compare with no middleware). It forwards Write/Flush immediately once in passthrough state (probe: WriteHeader(404), Write, Flush, then check rec.Flushed inside the handler).
- Reading a response header the handler may have set (trigger: Header().Get("ETag") or another mixed-case key). Non-canonical map keys (w.Header()["ETag"]) and both spellings at once must be handled deterministically (probe: set both keys, repeat the request 20 times, status must not flip).
- Wrapper that swaps or restores the header map (trigger: replacing Header() contents in a commit step). After ServeHTTP, an httptest.ResponseRecorder's rec.Header() must still hold what rec.Result().Header has (added header, sniffed Content-Type), as it does without the middleware.
