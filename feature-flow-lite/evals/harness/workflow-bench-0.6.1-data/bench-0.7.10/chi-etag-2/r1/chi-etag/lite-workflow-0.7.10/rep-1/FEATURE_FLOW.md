# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a stdlib-only `middleware` package.

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware` (or `go test -race .` for the router)
- Run it: library, no server; probe with `httptest.NewRecorder`/`httptest.NewServer` around a `chi.NewRouter()` in a scratch `_test.go` file in the package under test.
- CI (.github/workflows/ci.yml) runs Go 1.24.x-1.27.x on both ubuntu-latest and windows-latest; code must build on all of them, and tests must not assume Unix paths or behavior.

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, httptest), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. No CHANGELOG entry per change. No new dependencies (stdlib only).
Response writer wrappers: forward or deliberately handle Flush, Hijack, Push, ReadFrom and provide `Unwrap() http.ResponseWriter`, like `compressResponseWriter` and `wrap_writer.go`.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- No dependencies beyond the Go standard library; code builds on the oldest Go in go.mod (1.24).

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link line, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response writer wrapper: probe Flush, Hijack, ReadFrom (io.Copy), http.NewResponseController and Unwrap through it, and headers set after the first write.
- A response writer wrapper that latches the first WriteHeader (wroteHeader): probe WriteHeader(103) with a Link header, then WriteHeader(404) plus a body, on httptest.NewServer. 1xx codes must be forwarded without latching (compress.go passes later calls through), or the final status and headers are lost.
- A wrapper that buffers or snapshots the header map: probe trailers set after the first write in both forms, declared through the `Trailer` header and undeclared through `http.TrailerPrefix+"X"` keys, on the buffered path and the pass-through path, on httptest.NewServer.
- httptest.ResponseRecorder has no Hijacker, does not strip 304 headers, and does not return http.ErrBodyNotAllowed. Probe Hijack, 304 headers, trailers and Write errors after 204/304 on httptest.NewServer, not the recorder.
