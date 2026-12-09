# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with a `middleware` subpackage; stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: `httptest.NewServer` with a `chi.NewRouter()` that `Use`s the middleware; probe with `net/http` client or `curl`.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in
  `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion
  libs), a row in the README "Core middlewares" table (alphabetical-ish) plus its
  `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link below the table.
  No CHANGELOG entry (CHANGELOG only lists release links).
- A middleware that wraps the ResponseWriter: forward or deliberately handle Flush, Hijack,
  Push, io.ReaderFrom and Unwrap the way `middleware/compress.go` / `wrap_writer.go` do.

## Standing criteria

- The existing test suite still passes with `-race`; `go vet` and `gofmt -l` are clean.
- A new public feature follows the Conventions above; no new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: differential test against the unwrapped handler across Write,
  WriteHeader, Flush, Hijack, ReadFrom and header changes after the first write.
- Header-list parsing (If-None-Match, Accept-*, etc.): quoted values may contain commas, so
  probe a quoted member with a comma inside; splitting the field on "," is a bug.
