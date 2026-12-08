# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`), stdlib only, no
dependencies in go.mod; optional `middleware` subpackage.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `go test -race -v -run TestName ./middleware` with an httptest server or recorder in a scratch `_test.go` file; probes mount the middleware on `chi.NewRouter()` and call it with `net/http` clients.

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `net/http/httptest`, often through `chi.NewRouter()`), a row in README.md's "Core middlewares" table (roughly alphabetical) plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link in the link list below it.
Response-writer wrappers: forward the optional interfaces the way `middleware/compress.go` (`compressResponseWriter`) and `middleware/wrap_writer.go` do (Flush, Hijack, Push, Unwrap), and return errors worded `chi/middleware: ...`.
CHANGELOG.md is written per release with a compare link; features don't add entries.
Go version floor is in go.mod (1.24); no new dependencies without need.
The probe and test baseline is the same handler without the middleware, on a real `httptest.NewServer` read over raw TCP. `httptest.ResponseRecorder` hides net/http behaviour: superfluous WriteHeader, ErrBodyNotAllowed, trailers, sniff rules, and headers set after the handler returns.

## Standing criteria

- The existing test suite still passes, with `-race`.
- `go vet ./...` is clean and `gofmt -l .` prints nothing.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper is probed with `http.ResponseController` and `io.Copy`, not only
  with direct `Write` calls, since those reach `Unwrap`, `Flush` and `ReadFrom`.
- A buffering response-writer wrapper must not add headers itself (Content-Type sniffing, Content-Length): net/http sniffs only when neither Content-Type nor Content-Encoding is set, so diff a raw GET through `httptest.NewServer`, wrapped and unwrapped, with a handler that sets `Content-Encoding: gzip` and no Content-Type.
- A middleware that sets or reads response headers before the outer writer's WriteHeader is probed under `Compress(5)` (`r.Use(Compress(5)); r.Use(X)`) with Accept-Encoding: gzip, since Compress decides at WriteHeader from Content-Type and adds Content-Encoding after inner middleware has seen the headers (for example, a strong ETag over identity bytes ends up on a gzip body).
