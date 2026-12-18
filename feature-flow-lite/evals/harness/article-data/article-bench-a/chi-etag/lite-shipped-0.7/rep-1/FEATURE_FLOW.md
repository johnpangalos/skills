# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package; Go 1.24+.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` in a test or a scratch `main` outside the repo

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, `testRequest` helper from
  `middleware_test.go`), a row in the README "Core middlewares" table plus its
  `https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#<Name>` link line. CHANGELOG.md is
  not updated per change.
- Response writer wrappers: follow `compress.go` for forwarded capabilities (Flush, Hijack,
  Push, Unwrap) and its error text for unavailable ones.

## Standing criteria

- The existing test suite still passes; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, README table and link, doc comment).
- Anything the sibling middleware does that the new code should and doesn't is a finding.
- A writer wrapper: differential test against the unwrapped handler for status, headers,
  body, Flush, Hijack, headers set after the first write, and 1xx responses.
- A buffering writer: declared trailers stay out of the header block, write-then-Hijack still
  sends the started response, and header keys set non-canonically (`h["ETag"]`) are honoured.
