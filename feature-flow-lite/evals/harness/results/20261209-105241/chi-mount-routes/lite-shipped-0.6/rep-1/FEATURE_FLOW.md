# Feature Flow: chi

## Kind

Library: Go HTTP router (github.com/go-chi/chi/v5), no external dependencies.

## Checks

- Full: `go test -race ./...`, `go vet ./...`, `gofmt -l .` (must print nothing)
- Targeted: `go test -race -run '<TestName>' .` (router) or `./middleware`
- Run it: write a `zz_redteam_*_test.go` in package `chi` and run it with `go test -run`

## Conventions

- Router/tree bug fix: code in tree.go or mux.go, regression test in tree_test.go or mux_test.go next to similar tests (plain `testing`, table tests with `t.Run`, no assertion libraries). CHANGELOG.md only lists release links, so it is not updated per change.

## Standing criteria

- The existing test suite still passes; no new dependencies; gofmt-clean.
- Tests must not depend on the contents of methodMap/mALL: RegisterMethod is process-global and other tests register custom methods.
- Routing behavior (what ServeHTTP dispatches) is unchanged unless the request asks for it.

## Reviewer checklist

- The change follows the patterns around it (naming, test placement and style).
- Walk/Routes changes: compare output before and after for routers with Mount, Route, Group, With, Handle (mALL), Method, NotFound/MethodNotAllowed, and mounted non-chi handlers; nothing new may appear except what the request asks for.
