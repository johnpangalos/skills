# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Go HTTP router (github.com/go-chi/chi/v5) with a `middleware`
subpackage; Go stdlib only, no external dependencies (README "No external dependencies").

## Checks

- Full: `go test -race ./...`
- Full: `go vet ./...`
- Full: `test -z "$(gofmt -l .)"`
- Targeted: `go test -race -run TestName ./middleware`
- Run it: write a `zz_probe_test.go` in `./middleware` that builds a `chi.NewRouter()` or calls the middleware directly with `httptest.NewRecorder()` / `httptest.NewServer`, then `go test -run Probe ./middleware`
- Run it: read the change from `git archive <sha> | tar -x -C <scratch>` and probe there. `git worktree add` fails in this sandbox, and the shared working tree may be in use by another agent.

## Conventions

New middleware: `middleware/<name>.go` with a doc comment on the exported func, tests in `middleware/<name>_test.go` (package `middleware`, `httptest`), a row in the README "Core middlewares" table (alphabetical-ish, padded columns) plus a `[Name]: https://pkg.go.dev/github.com/go-chi/chi/v5/middleware#Name` link line below it.
Response-writer wrappers (see `middleware/compress.go`, `middleware/wrap_writer.go`): implement `Unwrap() http.ResponseWriter` and handle `http.Flusher`, `http.Hijacker`, `http.Pusher` deliberately; errors are prefixed `chi/middleware:`.

Response middleware that buffers (unlike compress.go, which streams) gets a no-op Flush for the buffered methods, decides the method before it wraps (other methods get a bare next.ServeHTTP), and does not defer its send, so Recoverer can still answer 500.
No new dependencies in go.mod; the minimum Go version is the one in go.mod (1.24).

## Standing criteria

- The existing test suite still passes, with `-race`.
- A new public middleware follows the Conventions above (file, tests, README row and link).
- `go vet ./...` is clean and `gofmt -l .` prints nothing.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, README table and link); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A response-writer wrapper: differential probe against the unwrapped handler for status, headers, body, Flush, Hijack and `http.NewResponseController`, in every call order (before and after first Write, after WriteHeader, a second WriteHeader).
- HTTP semantics follow the RFC (RFC 9110 for headers, status codes and conditional requests), not the common case: probe HEAD, 1xx, non-200 statuses and malformed header values.
- A wrapper that buffers and then rewrites the live header map (clear + copy of a snapshot) must keep late trailers in both forms, a declared `Trailer: X` and `http.TrailerPrefix+"X"` set after the first Write. Probe each one against the unwrapped handler over a raw TCP read of httptest.NewServer.
- A wrapper that defers the final status (buffering) must drop a 1xx WriteHeader that comes after the final status, as net/http does ('superfluous WriteHeader'). Probe: Write, then WriteHeader(103), read over raw TCP; there must be no 103 before the 200.
- A buffering wrapper must keep net/http's Write errors: ErrBodyNotAllowed, ErrHijacked, and ErrContentLength when writing past a handler-set Content-Length. Probe the (n, err) Write returns with and without the middleware.
