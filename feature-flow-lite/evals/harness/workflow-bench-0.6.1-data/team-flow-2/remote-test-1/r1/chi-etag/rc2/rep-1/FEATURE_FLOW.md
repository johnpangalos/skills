# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` subpackage; stdlib only, `go 1.24` floor.

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run 'TestName' ./middleware`
- Run it: no binary; probe with a `_test.go` file in `middleware` using `httptest.NewRecorder` or `httptest.NewServer` around `chi.NewRouter()`.
- Probe without touching the shared working tree: `git archive <sha> | tar -x -C <scratch>`, then run go test/vet/gofmt there.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is not updated per change.
- Response writer wrappers: forward Flush, Hijack, Push and `Unwrap() http.ResponseWriter` the way `middleware/compress.go` does, returning a `chi/middleware: ...` error when the underlying writer lacks the interface.
- No new module dependencies; keep go.mod's `go 1.24` (CI tests 1.24 to 1.27 on Linux and Windows).
- A middleware whose output depends on the encoded body bytes (ETag, hashing, signing) documents where it goes relative to Compress (outside it, so each content-coding gets its own strong validator).

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A wrapping response writer: Flush, Hijack, Push, ReadFrom and `http.NewResponseController` calls behave as the wrapped writer's would, except where the change says otherwise on purpose.
- A buffering response writer that sets headers itself (Content-Type sniffing, Content-Length) must match net/http's behaviour over the whole buffered body, not the first Write chunk. Probe: write `<` then `html>...` in two Writes and compare Content-Type with and without the middleware over httptest.NewServer.
- A wrapper that sets a 'hijacked' flag in Hijack must set it only after the underlying Hijack succeeds. Probe: wrap a writer whose Hijack returns an error, Write a body, then Hijack, and check that the body still arrives.
- A wrapper that decides on the first WriteHeader must forward 1xx informational codes (103 Early Hints) and keep waiting for the final status. Probe: WriteHeader(103) then Write and check that the middleware still acts on the 200.
- Header lookups for keys a handler or client may write directly into the map (ETag, If-None-Match, Content-Length) need a strings.EqualFold scan on both reads and deletes. Header().Get/Del only touch the canonical key.
