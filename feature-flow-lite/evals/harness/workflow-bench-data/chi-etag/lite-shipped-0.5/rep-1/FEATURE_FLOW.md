# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library, existing codebase: Go HTTP router (`github.com/go-chi/chi/v5`) plus `middleware` package; stdlib only.

## Checks

- Full: `go test ./...`; `go test -race ./...` (CI runs `make test`, which uses -race); `go vet ./...`; `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: library; probe with an `httptest` server or `httptest.NewRecorder` in a scratch `_test.go` file (delete it afterwards).

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`), a row in README.md's "Core middlewares" table kept alphabetical-ish, and a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. No CHANGELOG entry (CHANGELOG only links release diffs).
- A middleware that wraps the ResponseWriter forwards the optional interfaces the way `compress.go` does (Flush, Hijack, Push, Unwrap) and errors read `chi/middleware: ...`.

## Standing criteria

- The existing test suite still passes, including under `-race`.
- No new dependencies; go.mod unchanged.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Response-writer wrappers: probe Flush, Hijack, Push, Unwrap and `http.NewResponseController` through the wrapper.
- Buffering response writers: over a real `httptest.NewServer`, diff against plain net/http for declared trailers set after the body, Hijack after WriteHeader/Write (raw wire bytes), and an outer middleware that writes or sets headers after `next` returns.
