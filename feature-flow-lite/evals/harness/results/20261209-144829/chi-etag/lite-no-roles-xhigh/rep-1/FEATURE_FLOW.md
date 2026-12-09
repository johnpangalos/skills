# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (`github.com/go-chi/chi/v5`) with an optional `middleware` package.
Minimum Go is the `go` line in go.mod (1.24); CI runs Go 1.24–1.27 on Linux and Windows.

## Checks

- Full: `go clean -testcache && go test -race ./...` (CI runs `make test`: `-race` on `.` and
  `./middleware`), `go vet ./...`, `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: no binary; probe through `httptest.NewServer` / `httptest.NewRecorder` with a
  `chi.NewRouter()`, in a scratch `zz_redteam_*_test.go` file or a module outside the repo.

## Conventions

- New middleware: `middleware/<name>.go` plus `middleware/<name>_test.go` (package
  `middleware`, `httptest` with a `chi.NewRouter()`), a row in the README "Core middlewares"
  table and a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link
  below it. No CHANGELOG entry: CHANGELOG.md lists releases only.
- Response-writer wrappers: forward the optional interfaces the siblings forward (`Flush`,
  `Hijack`, `Push`, `Unwrap`; see `compress.go`, `wrap_writer.go`) unless forwarding would
  break the wrapper's promise.
- Don't use APIs newer than the go.mod minimum.

## Standing criteria

- The existing test suite still passes with `-race`; `go vet` and `gofmt -l` are clean.
- A new public feature follows the Conventions above, with a doc comment on every exported
  name.

## Reviewer checklist

- The change follows the patterns around it (naming, README row and link, doc comments);
  anything the sibling does that the new code should and doesn't is a finding.
- A response-writer wrapper gets a differential test against the unwrapped handler across
  call orders (before/after first write, Flush, Hijack, headers changed after WriteHeader,
  informational 1xx, a second WriteHeader) for status, headers, trailers and body.
- Compare a wrapper with the unwrapped handler on a real `httptest` server, not with what
  net/http is assumed to do: it drops unflushed body bytes on Hijack, sends `TrailerPrefix`
  trailers only on chunked responses, and refuses writes past a declared Content-Length.
- A buffering wrapper defers Flush rather than dropping it: replay the handler's flushes
  when sending, or the framing, sniffed Content-Type, trailers and hijacked bytes differ.
