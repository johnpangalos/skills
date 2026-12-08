# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware` package; Go 1.24+, no
third-party dependencies.

## Checks

- Full: `make test` (CI: `go test -race -v .` and `go test -race -v ./middleware`)
- Full: `go test ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: library, no binary; probe with a throwaway `middleware/zz_probe_test.go` using
  `httptest.NewServer` (real net/http server) or `httptest.NewRecorder`, run with
  `go test -run Probe ./middleware`, then delete it.
- To probe a git tree id (not a commit) without touching the working tree, extract it with `git archive <tree> | tar -x -C /tmp/<dir>` (`git worktree add` rejects tree ids) and run go test there.

## Conventions

- New middleware: `middleware/<name>.go` with a doc comment on the exported func,
  `middleware/<name>_test.go` next to it (package `middleware`, helpers `testRequest`,
  `assertEqual` in middleware_test.go), and a row in README.md's "chi/middleware Handler"
  table plus its `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link
  line below the table. No CHANGELOG entry (CHANGELOG only links release diffs).
- Response-writer wrappers: forward the optional interfaces the sibling (`compress.go`'s
  `compressResponseWriter`, `wrap_writer.go`) forwards, and provide `Unwrap()` for
  `http.ResponseController`.
- Package-level names share one namespace across `middleware/*.go` (e.g. `etagHeaders` already
  exists in nocache.go); pick names that don't collide.

## Standing criteria

- The existing test suite still passes; `go vet ./...` and gofmt are clean.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, doc comment, README table row and link).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper: probe through a real `httptest.NewServer`, not only a recorder,
  for Flush, Hijack and `http.NewResponseController`, before and after the first write.
- A middleware that sets a response header through a raw map key (`h["ETag"] = ...`) instead of the canonical key or `Set`: probe with `httptest.NewRecorder` and `rec.Header().Get(name)`. A non-canonical key is sent on the wire but `Get` and outer middleware cannot see it.
- A buffering response-writer wrapper that forwards 1xx codes: probe `WriteHeader(200)` then `WriteHeader(103)` through `httptest.NewServer` against the unwrapped handler. Once a final status is recorded, a later 1xx must be dropped, not sent ahead of the held response.
