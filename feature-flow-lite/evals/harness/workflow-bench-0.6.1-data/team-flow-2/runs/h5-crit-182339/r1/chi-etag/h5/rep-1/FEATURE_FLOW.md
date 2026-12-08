# Feature Flow: chi

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `go test -v -run TestName ./middleware` (library; probe with net/http/httptest)

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go`, a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Code is gofmt-clean and `go vet ./...` passes.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
