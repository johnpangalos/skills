# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`chi`) plus an optional `middleware` package; stdlib only, Go 1.24 minimum (go.mod).

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing (CONTRIBUTING asks for `goimports -w .`)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: `httptest.NewServer(r)` with a `chi.NewRouter()`; probes go in a scratch module or `zz_redteam_*_test.go` deleted afterwards

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, helpers `testRequest`/`assertEqual` from `middleware_test.go`), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line.
- CHANGELOG.md is written per release (compare links only); no entry per change.
- Wrapped response writers return `errors.New("chi/middleware: ...")` style errors for unavailable interfaces and provide `Unwrap() http.ResponseWriter`.

## Standing criteria

- The existing test suite still passes with `-race`; `go vet` and `gofmt` are clean.
- A new public feature follows the Conventions above.
- No new module dependencies.

## Reviewer checklist

- The change follows the patterns around it (naming, README table and link, doc comment); anything the closest sibling does that the new code should and doesn't is a finding.
- A middleware that wraps the ResponseWriter: decide per capability (Flusher, Hijacker, Pusher, `Unwrap` for `http.ResponseController`, 1xx `WriteHeader`) whether it is forwarded, and test it. With `Unwrap`, `ResponseController.Flush` reaches the inner writer unless the wrapper intercepts it.
- A wrapper that defers or rewrites headers: diff raw bytes against the unwrapped handler for a 1xx after the final status, headers and trailers set after the first Write, a header set under a non-canonical map key (`w.Header()["ETag"]`), and Hijack over HTTP/2 (`errors.Is(err, http.ErrNotSupported)`).
