# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its `middleware` package; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware` on Go 1.24–1.27, Linux and Windows)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewRecorder` / `httptest.NewServer` around a `chi.NewRouter()` in a test

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `httptest`, often through `chi.NewRouter()`),
  a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below it.
- CHANGELOG.md only lists releases with a compare link; features don't add entries.
- Go version floor is the `go` line in go.mod (1.24): no newer stdlib APIs.

## Standing criteria

- The existing test suite still passes, including with `-race`.
- A new public middleware follows the Conventions above.
- A middleware that wraps the ResponseWriter decides, for Flush, Hijack, Push, ReadFrom and
  `Unwrap` (http.ResponseController), whether to forward each, and tests that choice.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README row and link).
- Anything the closest sibling (e.g. `compress.go`, `wrap_writer.go` for writer wrappers) does
  that the new code should and doesn't is a finding.
- Wrapped writers: compare status, headers, body and Write errors with and without the
  middleware, before and after the first Write, Flush and Hijack.
- Wrapped writers: diff the raw wire (`httptest.NewServer` + `net.Dial`) against the unwrapped
  handler too, not only `httptest.ResponseRecorder`: trailers, chunked vs Content-Length and
  Content-Type sniffing differ between the two.
- Package-level names don't collide with existing ones in `middleware/` (e.g. `etagHeaders`
  already exists in nocache.go).
