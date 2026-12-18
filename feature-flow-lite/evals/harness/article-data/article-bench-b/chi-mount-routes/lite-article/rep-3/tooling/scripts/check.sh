#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# CI runs `make test` (go test -race for . and ./middleware); vet and gofmt are added here.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run go vet ./...
run sh -c 'out=$(gofmt -l .); test -z "$out" || { echo "gofmt needed: $out"; exit 1; }'
run go test -race ./...

exit $status
