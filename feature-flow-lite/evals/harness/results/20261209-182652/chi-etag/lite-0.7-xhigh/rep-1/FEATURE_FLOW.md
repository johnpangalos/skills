# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package; Go 1.24+, stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`, on Linux and Windows, Go 1.24–1.27)
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library; probe with `httptest.NewServer` / `httptest.NewRecorder` in a `zz_redteam_*_test.go` file or a scratch module.

## Conventions

- New middleware: `middleware/<name>.go` with a godoc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, table tests, `chi.NewRouter()` + `httptest`), a row in README.md's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below the table. CHANGELOG.md is release-only; don't edit it.
- Response-writer wrappers: follow `compress.go` — forward `Flush`, `Hijack`, `Push` where the promise allows, and provide `Unwrap()` for `http.ResponseController`.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- Stdlib only: no new entries in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, godoc, README row and link); anything the closest sibling middleware does that the new code should and doesn't is a finding.
- Wrapped `http.ResponseWriter`: every optional interface (Flusher, Hijacker, Pusher, ReaderFrom, Unwrap) is either forwarded or deliberately withheld, and the choice matches what the middleware promises.
- Tests pass on Windows too: no path separators or line endings baked into expectations.
- Buffering writers: replay what net/http would actually send. A handler's Content-Length caps the body, and a 200 written before Hijack has to be flushed or net/http drops it.
