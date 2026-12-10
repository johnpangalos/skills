# Feature Flow: chi

## Kind

Library (existing codebase): Go HTTP router `github.com/go-chi/chi/v5` plus its `middleware` package. Go 1.24 minimum; CI runs Go 1.24–1.27 on Linux and Windows.

## Checks

- Full: `go clean -testcache && go test -race ./...` (CI runs `make test`: `go test -race -v .` then `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: no app; drive middleware with `httptest.NewServer` / `httptest.NewRecorder` and a `chi.NewRouter()`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, helpers `testRequest` in middleware_test.go), a row in the README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link under it.
- CHANGELOG.md is only updated at release time; feature PRs don't touch it.
- Response-writer wrappers: compare against `compress.go` / `wrap_writer.go` for which of Flusher, Hijacker, Pusher, io.ReaderFrom and `Unwrap` they forward.
- No new dependencies; go.mod has none beyond the stdlib.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- Supports the Go versions in go.mod (don't use APIs newer than 1.24).

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link).
- Anything the sibling middleware does that the new code should and doesn't is a finding (forwarded interfaces, 1xx handling, Unwrap).
- A wrapping ResponseWriter behaves like the unwrapped one except where the request says otherwise: status, headers (including ones set after the first write), body, Flush, Hijack.
- A buffering writer: Hijack after a buffered Write sends what net/http would (status line and headers), and Write after Hijack returns `http.ErrHijacked`; compare on a raw TCP connection against the unwrapped handler.
