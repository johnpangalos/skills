# Feature Flow: chi

## Kind

library: Go HTTP router (package chi at the root, middleware in ./middleware), no dependencies.

## Conventions

- Router/tree change: mux.go or tree.go, tests in mux_test.go / tree_test.go as plain `testing`
  tests (table tests with `t.Run` where there are cases); README.md only for user-visible API.
- Middleware change: middleware/<name>.go, tests in middleware/<name>_test.go.
- CHANGELOG.md is written at release time, not per change.

## Standing criteria

- Existing public API and routing behavior unchanged unless the request says so (v5 semver).
- `go vet ./...`, `go test -race ./...` and gofmt pass (`scripts/check.sh`).
