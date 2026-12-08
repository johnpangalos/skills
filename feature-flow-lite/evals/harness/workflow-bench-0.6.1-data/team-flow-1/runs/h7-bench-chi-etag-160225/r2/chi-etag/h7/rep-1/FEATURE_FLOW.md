# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5) with a net/http `middleware` package; stdlib only, Go 1.24.

## Checks

- Full: `test -z "$(gofmt -l .)"` (gofmt-clean; prints nothing)
- Full: `go vet ./...`
- Full: `go test ./...`
- Full: `make test` (what CI runs: `go test -race -v .` then `go test -race -v ./middleware`)
- Targeted: `go test -race -run TestName ./middleware`
- To probe a commit without touching the shared working tree, extract it with `git archive <sha> | tar -x -C $(mktemp -d)`, add a `probe_test.go` in `middleware/` there, and run `go test -run TestProbe -v ./middleware`.
- Run it: library, no binary; probe with an `httptest.NewServer` in a scratch `_test.go` file in `middleware/` and run it with `go test -run TestProbe ./middleware`

## Conventions

- New middleware: `middleware/<name>.go` plus `middleware/<name>_test.go` (package `middleware`, using the `testRequest` helpers in `middleware/middleware_test.go`); a row `| [Name] | description |` in README.md's "Core middlewares" table and a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line in the link block under it. No CHANGELOG.md entry per feature.
- A middleware that wraps the ResponseWriter follows `middleware/compress.go` / `middleware/wrap_writer.go`: it provides `Unwrap() http.ResponseWriter` and handles Flush, Hijack and Push explicitly.
- A middleware's doc comment says where it goes in the chain when NoCache, Compress or GetHead change what it sees (request validators, Content-Encoding, HEAD vs GET).

## Standing criteria

- The existing test suite still passes (`go test ./...`, `make test`), `go vet ./...` is clean and the code is gofmt-clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, file placement, README table row and link, doc comment on the exported identifier).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A ResponseWriter wrapper: check what `http.NewResponseController(w).Flush()`, `.Hijack()` and `io.Copy(w, r)` do through it, since ResponseController follows `Unwrap()` to the underlying writer.
- A ResponseWriter wrapper that buffers: compare it against the base on a raw connection for each of these. (1) Trailer declared, then set after Write. (2) A 1xx arrives before the handler returns. (3) Write and then Hijack: the bytes written before the Hijack reach the client. (4) Write after Hijack returns http.ErrHijacked. (5) WriteHeader with an invalid code panics inside the handler. Round 1 missed (1)-(3) and (5), and the final read caught (4).
- Middleware that reads conditional request headers or hashes the response body: chain it next to NoCache (which strips If-None-Match/ETag from the request) and Compress (which changes Content-Encoding) in both orders, and check that the doc comment states the order that works.
