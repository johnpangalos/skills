# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package; stdlib only, no third-party dependencies.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `go test -race -v ./middleware`); `go vet ./...`; `gofmt -l .` must print nothing
- Targeted: `go test -race -run <TestName> ./middleware`
- Run it: write an `httptest`-based Go test or a scratch `main` that mounts the middleware on `chi.NewRouter()`

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`, helpers in `middleware_test.go`), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line. CHANGELOG.md is not updated per feature.
- Response-writer wrappers: copy the optional interfaces `compress.go`'s `compressResponseWriter` handles (Flush, Hijack, Push, Unwrap) and its error wording (`chi/middleware: http.Hijacker is unavailable on the writer`).
- CI matrix starts at Go 1.24: don't use newer stdlib APIs.

## Standing criteria

- The existing test suite still passes; `go vet ./...` and `gofmt -l .` are clean.
- A new public feature follows the Conventions above. No new dependencies in go.mod.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README table row and link line); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Wrappers: probe through `http.NewResponseController` as well as direct type assertions (Flush, Hijack, Unwrap).
- Buffering writers (trigger: a wrapper that holds back headers/body until the handler returns): diff against the bare handler on the raw wire for 101 vs other 1xx, Content-Type sniffing on 204/304, non-canonical header keys (`h["ETag"]`), and trailers (declared and `http.TrailerPrefix`, including set-then-deleted after the first write).
