#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Mirrors .github/workflows/CICD.yml (fmt, clippy, test); the cross-target matrix,
# MSRV build and packaging stay in CI.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run cargo fmt -- --check
run cargo clippy --locked --all-targets --all-features -- -Dwarnings
run cargo test --locked

exit $status
