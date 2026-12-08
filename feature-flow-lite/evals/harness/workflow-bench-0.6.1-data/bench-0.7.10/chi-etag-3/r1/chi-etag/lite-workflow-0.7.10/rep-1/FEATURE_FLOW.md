# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) and its
`middleware` package; standard library only, no third-party dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `go test -race -v -run TestName ./middleware` with an `httptest.NewServer` (or `httptest.NewRecorder`) around a `chi.NewRouter()` that `Use`s the middleware

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
`middleware/<name>_test.go` (package `middleware`), and a row in the README "Core middlewares"
table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line.
CHANGELOG.md is only updated at release time; no entry per change.
httptest.ResponseRecorder never sets Content-Length, keeps HEAD bodies, does not strip 304 headers, and snapshots headers at the first WriteHeader. Wire-level behavior (Content-Length, HEAD, 304, 1xx timing, hijack) needs an httptest.Server with net.Dial or http.Get, not a recorder differential.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper forwards or deliberately handles each optional interface the
  wrapped writer can have (http.Flusher, http.Hijacker, http.Pusher, io.ReaderFrom, Unwrap for
  http.ResponseController), and a buffering wrapper never lets one of them send bytes early.
A response wrapper that holds the body must forward 1xx interim responses (103 Early Hints) when the handler sends them, not replay them at the final status. Trigger: a slice or field that stores interim codes in a wrapper. Probe: on an httptest.Server, a handler sends 103 and then waits on a channel; the client's httptrace Got1xxResponse must fire before the handler is released.
A wrapper that calls http.DetectContentType itself must follow net/http's sniff rule: only the canonical Content-Type key counts, and there is no sniff when Content-Encoding is non-empty or Transfer-Encoding is set. Trigger: DetectContentType in middleware/*.go. Probe: the handler sets Content-Encoding: gzip, sets no Content-Type and writes bytes; diff the wrapped and plain headers.
A wrapper that resets the live header map (clear/maps.Copy) to replay a snapshot must keep trailer values the handler set after its last Write (declared Trailer names and http.TrailerPrefix keys). Trigger: clear(w.Header()) in a wrapper. Probe: Trailer: X-Sum, write a body, then set X-Sum, and compare rec.Result().Trailer.
A buffering wrapper must still Write the held body for HEAD, so net/http computes Content-Length and drops the body itself. Trigger: a `head` flag that skips the body write. Probe: send a raw HEAD over net.Dial to an httptest.Server where the handler writes "hello"; expect Content-Length: 5 and no bytes after the headers.
