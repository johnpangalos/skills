#!/bin/bash
# checks.sh <part>: suite | lint | docs | tests-added
set -u
case "$1" in
  suite)
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    for mode in "" --sqlite-autocommit; do
      if .venv/bin/pytest -q -p no:cacheprovider --hypothesis-seed=0 $mode >"$log" 2>&1; then tail -1 "$log"; else grep -E "^(FAILED|ERROR)|passed|failed" "$log" | tail -15; exit 1; fi
    done ;;
  lint)
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    run() { "$@" >"$log" 2>&1 || { echo "failed: $*"; tail -15 "$log"; exit 1; }; }
    run .venv/bin/black . --check
    run .venv/bin/flake8
    run .venv/bin/mypy sqlite_utils tests
    run .venv/bin/ty check sqlite_utils
    run .venv/bin/cog --check README.md docs/*.rst
    echo "black, flake8, mypy, ty and cog clean" ;;
  docs) git diff HEAD -- docs/python-api.rst | grep -qE "^\+.*before_swap" && echo "before_swap documented" || { echo "docs/python-api.rst doesn't describe before_swap"; exit 1; } ;;
  tests-added) git add -AN tests; git diff HEAD -- tests | grep -qE "^\+.*before_swap" && echo "before_swap tests added" || { echo "no before_swap tests added under tests/"; exit 1; } ;;
esac
