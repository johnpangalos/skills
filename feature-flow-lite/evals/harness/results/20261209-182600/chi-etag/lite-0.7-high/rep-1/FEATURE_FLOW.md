# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its `middleware` package; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router then `./middleware`, with -race), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` in a test, or a scratch `main.go` outside the repo importing chi via a `replace` directive

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, often driving a `chi.NewRouter()` with `httptest`), a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line, both alphabetical-ish.
- A middleware that wraps the ResponseWriter decides for each of Flush, Hijack, Push and Unwrap whether it forwards it (see `compress.go`), and tests each decision.
- CHANGELOG.md is written per release, not per change: don't edit it.

## Standing criteria

- The existing test suite still passes, with -race.
- A new public feature follows the Conventions above.
- Supports the four most recent Go versions (go.mod says `go 1.24`): no stdlib API newer than that.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link, test placement).
- Anything the sibling middleware does that the new code should and doesn't is a finding (e.g. forwarding Flush/Hijack/Push/Unwrap on wrapped writers).
- Wrapped writers: run a handler through the middleware and without it and diff status, headers and body, including headers set after the first write, trailers and 1xx responses.
- Buffering writers: Write returns net/http's errors (ErrBodyNotAllowed after 204/304, ErrContentLength past a declared Content-Length, ErrHijacked after Hijack), and Hijack sends what was written before it, as net/http does. Diff raw bytes against the unwrapped handler; don't assume what net/http sends.
