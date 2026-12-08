# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package; Go 1.24, stdlib only.

## Checks

- Full: `make test` (CI: `go test -race -v .` then `go test -race -v ./middleware`)
- Full: `go test ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware` (or `go test ./middleware`)
- Run it: library, no server; probe with `httptest.NewServer`/`httptest.NewRecorder` around a `chi.NewRouter()` using the middleware, in a scratch `zz_*_test.go` file in `middleware/`.
- In a probe, an http.Transport RoundTrip against a 101 handler over httptest.NewServer hangs. Use a logging fake ResponseWriter (wrap httptest.ResponseRecorder and print WriteHeader/Write) to see the call order, and run probes with `go test -timeout 20s`.

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it. No CHANGELOG entry per change (CHANGELOG only links release diffs).
Response-writer wrappers: copy `middleware/compress.go`'s shape (forward Flush/Hijack/Push, return an error naming `chi/middleware` when unavailable, `Unwrap()` to the underlying writer).
Response-writer wrappers forward a repeated WriteHeader to the underlying writer on streaming paths, as compress.go does, so net/http's superfluous-WriteHeader diagnostic still fires.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above; no new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, README table row and link, doc comments, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper is probed with `http.NewResponseController(w)` (Flush, Hijack) as well as type assertions, since ResponseController falls through to `Unwrap()`.
- A wrapper that buffers or replays headers (it clones Header() or clears and recopies it at the end) is probed with a handler that declares `Trailer: X` and sets X and an `http.TrailerPrefix` key after writing the body. Compare res.Trailer over httptest.NewServer with and without the middleware; the trailers must survive.
- A wrapper that special-cases 1xx in WriteHeader is probed with WriteHeader(101) then Write. net/http treats 101 as final (not informational), so the bytes must reach the underlying writer before the handler returns, with no later WriteHeader(200).
