# Feature Flow: chi

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library; probe with an `httptest` server or `httptest.NewRecorder` in a `zz_` test file in `middleware/`

## Conventions

New middleware: `middleware/<name>.go` with doc comment, tests in `middleware/<name>_test.go`, a row in README.md's "chi/middleware Handler" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, README table and link, tests next to the code); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper handles Flush, Hijack, Push, ReadFrom and Unwrap deliberately (forward, or hold back if it buffers).
