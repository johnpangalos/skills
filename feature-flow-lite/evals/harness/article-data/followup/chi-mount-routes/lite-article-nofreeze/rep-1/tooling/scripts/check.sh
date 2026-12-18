#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# CI runs `make test` (go test -race for the router and middleware); vet and gofmt are
# required by maintainers. Kept fast enough to run on every finish.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run go vet ./...
run go test -race ./...
run sh -c 'out=$(gofmt -l .); test -z "$out" || { echo "$out"; exit 1; }'

exit $status
