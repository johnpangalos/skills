# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` package; stdlib only,
no third-party dependencies; minimum Go version in `go.mod` (CI tests the four latest Go releases).

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing (CONTRIBUTING asks for `goimports -w .`)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(handler)` in a test or probe file; there is no app to start.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func,
  `middleware/<name>_test.go` next to it (package `middleware`, table tests or `t.Run`
  subtests, often through `chi.NewRouter()` and `httptest`), a row in the README's
  "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`
  link below the table. CHANGELOG.md is not updated per change (release entries only link the diff).
- Response-writer wrappers: forward 1xx interim responses without committing the status
  (see `basicWriter.WriteHeader`), expose `Unwrap()`, and decide for `Flush`, `Hijack`,
  `Push` and `io.ReaderFrom` whether each is forwarded (see `compressResponseWriter`).

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes; no new dependencies in `go.mod`.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link).
- Anything the closest sibling (named in the handoff) does that the new code should and doesn't is a finding.
- Response-writer wrappers: compare wrapped and unwrapped responses through a real
  `httptest.NewServer` (status, headers, body, trailers, Content-Length/Transfer-Encoding),
  including `http.NewResponseController(w)` calls, which reach the inner writer through `Unwrap()`.
- Wrappers that hold a response: compare the raw wire bytes for Hijack after WriteHeader/Flush
  (net/http sends the committed status line and headers before handing over the connection).
