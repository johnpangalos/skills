#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# CI (.github/workflows/ci.yml) runs `make test`, i.e. `go test -race` on . and ./middleware.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run go vet ./...
run sh -c 'out=$(gofmt -l .); test -z "$out" || { echo "$out"; exit 1; }'
run go test -race -count=1 ./...

exit $status
