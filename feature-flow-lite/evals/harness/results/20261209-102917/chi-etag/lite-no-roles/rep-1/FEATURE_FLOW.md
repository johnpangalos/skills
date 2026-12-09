# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its `middleware` package.

## Checks

- Full: `gofmt -l .` (must print nothing), `go vet ./...`, `go test -race ./...` (CI runs `make test`: router and middleware packages with `-race`)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer` in a test or a `zz_redteam_*_test.go` probe file

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go`, a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below it. CHANGELOG.md is only edited at release time.
- Response-writer wrappers: decide per capability (Flush, Hijack, Push, ReadFrom, Unwrap) whether to forward; see `compress.go` and `wrap_writer.go`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table and link).
- Anything the closest sibling middleware does that the new code should and doesn't is a finding.
- Wrapped writers: compare against the unwrapped writer for status, headers, body, Flush, Hijack and `http.NewResponseController`.
- Buffering writers: Hijack after a buffered Write must send what was written first, as net/http does (compare raw bytes over `net.Dial`).
