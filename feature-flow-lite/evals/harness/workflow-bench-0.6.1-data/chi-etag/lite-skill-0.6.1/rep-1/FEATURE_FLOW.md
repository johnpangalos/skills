# Feature Flow: chi

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` package; standard library only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: `go test` with `httptest.NewRecorder`/`httptest.NewServer` around a `chi.NewRouter()` using the middleware

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion libs), a row in README's "Core middlewares" table (alphabetical-ish order) plus a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it. CHANGELOG.md is only updated at release time; don't touch it.
- Response-writer wrappers: forward the optional interfaces the sibling (`compress.go`'s `compressResponseWriter`) forwards (Flush, Hijack, Push, Unwrap), with errors worded `chi/middleware: http.Hijacker is unavailable on the writer`; a buffering wrapper must not let Flush/ReadFrom send bytes early.

## Standing criteria

- The existing test suite still passes with `-race`; `go vet` and `gofmt -l` are clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, README table row and link, doc comment, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Trigger: a response writer that buffers or snapshots headers. Check: a wire differential (wrapped vs unwrapped over httptest.NewServer) that compares both resp.Header and resp.Trailer for declared trailers and http.TrailerPrefix keys set before or after the first Write, or deleted after it. Also check 304 header stripping on an httptest.NewRecorder, because the server strips Content-Type on 304 itself.
