# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware` package; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: router and middleware with `-race -v`), `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(handler)` in a test; there is no app binary.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line.
- Response-writer wrappers: decide per capability (Flush, Hijack, Push, ReadFrom, Unwrap) whether to forward; see `compress.go` and `wrap_writer.go`.
- CHANGELOG.md is written per release, not per change; leave it alone.

## Standing criteria

- The existing test suite still passes with `-race`; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above.
- Supports the four most recent Go versions (go.mod `go 1.24`): no newer stdlib APIs.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment style, README table and link).
- Anything the closest sibling middleware does that the new code should and doesn't is a finding.
- A response-writer wrapper is diffed against the unwrapped handler: status, headers (including ones set after the first write), body, Flush/Hijack behaviour.
- A buffering writer keeps declared trailers set after the first write out of the header block and still sends them as trailers (check with a real client: `resp.Header` vs `resp.Trailer`).
