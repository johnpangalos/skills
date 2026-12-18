#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Run by feature-flow's Stop hook on every finish, by CI, and by reviewers, so keep it fast.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run go vet ./...
run go test -race ./...
run sh -c 'out="$(gofmt -l .)"; test -z "$out" || { echo "$out"; false; }'

exit $status
