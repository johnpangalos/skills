# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`), `go vet ./...`, `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: write a probe `main` or test using `httptest.NewServer(handler)` and a real `http.Client`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest` + `chi.NewRouter()`), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is release-only (no Unreleased section); don't edit it.
- Response-writer wrappers: provide `Unwrap()` and expose Hijack/Push only when the wrapped writer has them (pick the wrapper type per capability, as `wrap_writer.go` does; `compress.go` always exposes them, which a probe flagged), unless forwarding would break what the wrapper promises.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above; code is gofmt-clean and `go vet` clean.
- Supports the oldest Go in the CI matrix (go.mod `go` line).

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link, test file placement).
- Anything the closest sibling does that the new code should and doesn't is a finding (for writer wrappers: Flush, Hijack, Push, Unwrap, 1xx informational headers, behaviour after hijack).
- Writer wrappers: run the same handlers with and without the wrapper and diff status, headers, body, trailers and returned errors.
- Buffering writers: also diff the Write errors net/http returns (`ErrBodyNotAllowed` for 101/204/304, `ErrContentLength`, `ErrHijacked`) and Content-Type sniffing around Flush, through a real `httptest.NewServer` (the recorder enforces none of these).
