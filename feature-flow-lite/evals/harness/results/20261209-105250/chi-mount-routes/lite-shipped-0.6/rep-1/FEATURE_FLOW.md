# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5), stdlib only.

## Checks

- Full: `go test -race ./...` (CI runs `make test` = `go test -race -v .` and `./middleware`)
- Full: `go vet ./...`
- Full: `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run 'TestName' .`
- Run it: write a `zz_redteam_*_test.go` in package `chi` and run it with `go test -run`.

## Conventions

- Router/tree bug fix: change in `tree.go` or `mux.go`; regression test in `tree_test.go`
  (tree/Walk) or `mux_test.go` (routing/Routes), plain `testing` with table tests and
  `t.Fatalf`, no assertion libraries. CHANGELOG.md is not updated per change (release links only).
- Tests that depend on the full method set must tolerate custom methods: mux_test.go calls
  RegisterMethod("BOO") on the shared methodMap, so derive expected sets from reverseMethodMap.

## Standing criteria

- The existing test suite still passes; `go vet ./...` and `gofmt -l .` are clean.
- No new dependencies; no exported API change unless requested.

## Reviewer checklist

- The change follows the patterns around it (naming, tests in `*_test.go` beside the code).
- Walk/Routes output: compare against the old code on routers the request doesn't target; any
  new or missing entry there is a finding.
- Handlers are often func values (`http.HandlerFunc`): comparing them with `==` panics at
  runtime; never compare `http.Handler` interfaces.
