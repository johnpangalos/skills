# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its stdlib-only
`middleware` package. Minimum Go is 1.24 (go.mod); CI runs Go 1.24–1.27 on Linux and Windows.

## Checks

- Full: `go clean -testcache && go test -race ./...` (CI's `make test` runs `-race -v` on `.` and `./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: no app; probe with `httptest.NewServer` (real net/http server) or `httptest.NewRecorder` in a scratch test

## Conventions

- New middleware: `middleware/<name>.go` and `middleware/<name>_test.go` (package `middleware`, table tests with `httptest`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. No per-feature CHANGELOG entry (releases only link the compare view).
- Response-writer wrappers: follow `compress.go` / `wrap_writer.go` — forward `Hijack`, `Push`, `Unwrap`, and decide `Flush` deliberately; error text `chi/middleware: http.X is unavailable on the writer`.
- Stdlib only: no new module dependencies, and no stdlib API newer than Go 1.24.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public middleware follows the Conventions above (file, test file, README row and link).
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment style, README table and link); anything the closest sibling middleware does that the new code should and doesn't is a finding.
- A response-writer wrapper is checked against the unwrapped writer with a real `httptest.NewServer` (not only a recorder): status, headers, body, Flush, Hijack, 1xx, HEAD, headers set after the first write, trailers.
- net/http itself strips Content-Type and Content-Length from every 304 on the wire, so a middleware's own 304 header handling needs a recorder test too.
- A buffering wrapper defers Flush to the end rather than dropping it (dropping it loses chunked encoding and `http.TrailerPrefix` trailers), sends what it buffered before a Hijack as net/http does, and wraps `http.ErrNotSupported` in its "unavailable" errors.
