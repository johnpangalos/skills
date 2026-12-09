# Feature Flow: chi

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package.

## Checks

- Full: `go test -race ./...` (CI runs `make test`: `go test -race -v .` and `./middleware`, Go 1.24–1.27, Linux and Windows); `go vet ./...`; `gofmt -l .` prints nothing
- Targeted: `go test -race -run TestName ./middleware`
- Run it: no app; probe with `httptest` (use `httptest.NewServer` when net/http's own behaviour matters: HEAD bodies, 304 header suppression, hijacking)

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, stdlib `testing` + `httptest`, no assertion libs), a row in the README "Core middlewares" table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link. CHANGELOG.md is only updated at release time.
- Response-writer wrappers: decide for Flush, Hijack, Push and Unwrap (`http.ResponseController`) whether to forward each; see `compress.go` and `wrap_writer.go`.

## Standing criteria

- The existing test suite still passes with `-race`.
- A new public feature follows the Conventions above.
- Minimum Go version is the one in go.mod (1.24); don't use newer stdlib APIs.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comments, README row and link).
- Anything the closest sibling (e.g. Compress for writer wrappers) does that the new code should and doesn't is a finding.
- Writer wrappers: compare wrapped vs unwrapped output for status, headers, body, and headers set after the first write; check Flush/Hijack/ResponseController behaviour, including Hijack after a write.
- Parsers of list-valued request headers (If-None-Match, Accept-*): repeated header lines combine into one comma list, and a malformed list must take the safe path (e.g. no 304), not match on a member parsed before the junk.
