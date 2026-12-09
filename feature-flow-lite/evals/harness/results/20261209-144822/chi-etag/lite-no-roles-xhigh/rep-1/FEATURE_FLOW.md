# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (`github.com/go-chi/chi/v5`) plus its
`middleware` package; stdlib only, minimum Go from `go.mod` (1.24).

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`, on Linux and Windows, Go 1.24–1.27)
- Full: `go vet ./...`
- Full: `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library; probe with an `httptest.NewServer` (real server for 1xx, trailers, hijack) or `httptest.NewRecorder` in a `zz_redteam_*_test.go` next to the code, deleted afterwards.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func; tests in `middleware/<name>_test.go` (package `middleware`, chi router + `httptest`); a row in README's "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line; no CHANGELOG entry (CHANGELOG is written per release).
- Middleware that wraps the ResponseWriter: decide Flush, Hijack, Push and Unwrap against the sibling `compress.go`.
- No new dependencies: `go.mod` has no requires.

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public feature follows the Conventions above.
- Code builds with the `go.mod` minimum Go version; no newer stdlib APIs.
- Tests don't depend on OS-specific paths or line endings (CI runs on Windows).

## Reviewer checklist

- The change follows the patterns around it (naming, README table and link, doc comment).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A ResponseWriter wrapper: diff wrapped vs unwrapped responses (status, headers, body, trailers, 1xx) across call orders; `http.ResponseController` (via `Unwrap`) must not bypass what the wrapper promises.
- `httptest.ResponseRecorder` records a 1xx as the final status; check 1xx behaviour against a real `httptest.NewServer`.
- A wrapper that buffers and replays a response commits the 200 the way the handler did (`Write` alone vs `WriteHeader` first): the recorder sniffs Content-Type only on an implicit 200.
