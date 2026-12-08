# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a middleware package

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `go test -race -v ./middleware` (library; probe with httptest in a test file)

## Conventions

- New middleware: middleware/<name>.go with a doc comment on the exported func, tests in middleware/<name>_test.go, a row in the README.md middleware table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line.
- Response-writer wrappers: forward Flush/Hijack/Push/Unwrap like compressResponseWriter in middleware/compress.go, unless the wrapper buffers.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new module dependencies (go.mod unchanged) unless the request asks for one.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A wrapped ResponseWriter: check Flush, Hijack, Push, ReadFrom and Unwrap, and multiple WriteHeader calls, against what the wrapper promises.
