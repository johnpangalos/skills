# Feature Flow: chi

## Kind

Existing codebase: Go library (net/http router `chi` plus the optional `middleware` package).
`go.mod` says `go 1.24`; CI tests Go 1.24–1.27 on Linux and Windows.

## Checks

- Full:
  - `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
  - `go vet ./...`
  - `gofmt -l .` prints nothing (CONTRIBUTING asks for `goimports -w .`)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: no app; probe with `httptest.NewServer(handler)` or `httptest.NewRecorder()` in a test.

## Conventions

- New middleware: `middleware/<name>.go` with a godoc comment on the exported func; tests in
  `middleware/<name>_test.go` (package `middleware`); a row in the README "Core middlewares"
  table plus its link `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name`.
- CHANGELOG.md holds release entries only; features don't get a line there.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code builds with the Go version in `go.mod`.

## Reviewer checklist

- The change follows the patterns around it (naming, godoc, README row and link).
- Anything the closest sibling does that the new code should and doesn't is a finding.
- A middleware that wraps `http.ResponseWriter` decides, per capability, whether it forwards
  Flush, Hijack, Push and Unwrap (`http.ResponseController`), against what it promises; see
  `wrap_writer.go` and `compress.go`. Check it composed with chi's own middleware (Compress,
  Timeout, Recoverer, Logger) in both orders.
- Code that reads a list header (If-None-Match, Accept-*) is probed with several field lines,
  including an empty one.
