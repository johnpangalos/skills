# Feature Flow: chi

<!-- Written by feature-flow-lite on its first run in this repo. Edit it like a CLAUDE.md: hold
only what can't be read from the code. Checks: scripts/check.sh. Reviewer checklist: REVIEW.md. -->

## Kind

Library: Go HTTP router (package chi at the root, middleware in ./middleware), no dependencies.

## Conventions

- Router/tree change: code in mux.go or tree.go, tests in mux_test.go / tree_test.go in package
  chi, plain `testing` with table tests and `t.Fatalf`, no assertion libraries.
- Middleware: middleware/<name>.go with middleware/<name>_test.go; README.md lists middlewares.
- New HTTP method or public API: README.md and chi.go (Router interface) too.
- CHANGELOG.md is written at release time; changes don't add entries.

## Standing criteria

- The existing test suite still passes, including under -race, because CI runs `go test -race`.
- No new dependencies in go.mod: chi is dependency-free on purpose.
- Public API and routing behavior stay backward compatible unless the request says otherwise.
