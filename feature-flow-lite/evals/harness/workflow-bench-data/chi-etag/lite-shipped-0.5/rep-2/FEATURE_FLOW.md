# Feature Flow: go-chi/chi

## Kind

Library: Go HTTP router (`chi`) plus a stdlib-compatible `middleware` package.

## Checks

- Full: `gofmt -l .` (must print nothing); `go vet ./...`; `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`)
- Targeted: `go test -race -run TestName ./middleware`
- Run it: write a throwaway `_test.go` probe in `middleware/` (or a `main` in a temp dir using `httptest.NewServer` + `chi.NewRouter`) and delete it afterwards.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go`, a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is only written at release time; don't add entries.
- Response-writer wrappers: forward `http.Flusher`, `http.Hijacker`, `http.Pusher` and `Unwrap() http.ResponseWriter` the way `middleware/compress.go` does, with errors worded `chi/middleware: http.Hijacker is unavailable on the writer`.

## Standing criteria

- The existing test suite still passes with `-race`; code is gofmt-clean and `go vet` clean.
- A new public feature follows the Conventions above.
- No new dependencies in go.mod; code builds on the oldest Go in the CI matrix.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table + link, tests next to the code).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Wrappers: probe through a real `httptest.NewServer`, not only a recorder, including `http.NewResponseController(w).Flush()` and Hijack.
- Buffering wrappers: diff against no middleware for trailers (declared `Trailer:` and `http.TrailerPrefix`), a handler panic under a recoverer (no buffered headers leak), and headers an outer middleware sets after `next` returns.
