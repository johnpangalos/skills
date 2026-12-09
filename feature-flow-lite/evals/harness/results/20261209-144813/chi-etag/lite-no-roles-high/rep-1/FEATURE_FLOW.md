# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package.

## Checks

- Full (CI runs `make test`, i.e. `go test -race -v .` and `go test -race -v ./middleware`, on
  Go 1.24 to 1.27, Linux and Windows):
  - `go test -race ./...`
  - `go vet ./...`
  - `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(chi router)` in a test, or `go run ./_examples/<name>`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no
  assertion libraries), a row in README.md's "Core middlewares" table plus its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line.
- CHANGELOG.md is only written at release time; changes don't add entries.
- Keep to the Go version in go.mod (oldest supported of the four most recent releases).

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet` clean.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table and link).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- A middleware that wraps the ResponseWriter: check which of Flusher, Hijacker, Pusher,
  io.ReaderFrom and `Unwrap` (used by `http.ResponseController`) it forwards, and that each
  choice fits what the middleware promises.
- Header and trailer behaviour of a wrapping writer is checked through `httptest.NewServer`, not
  only `httptest.ResponseRecorder` (its live header map hides headers set after the first write).
- Header-list parsing trims OWS as SP and HTAB only (`strings.Trim(s, " \t")`), not
  `textproto.TrimString` or `strings.TrimSpace`.
