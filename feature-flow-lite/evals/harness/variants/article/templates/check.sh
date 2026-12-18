#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Run by feature-flow's Stop hook on every finish, by CI, and by reviewers, so keep it fast:
# move anything slow (a full browser matrix, a release build) to CI.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

# One `run` line per check, in the order CI runs them, e.g.:
# run go test ./...
# run go vet ./...
# run sh -c 'test -z "$(gofmt -l .)"'

exit $status
