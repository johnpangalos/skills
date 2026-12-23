#!/bin/bash
# checks.sh <part>: suite | lint | changelog | tests-added
set -u
case "$1" in
  suite)
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    if .venv/bin/pytest -q -n 4 -p no:cacheprovider -m "not serial" >"$log" 2>&1; then tail -1 "$log"; else grep -E "^(FAILED|ERROR)|passed|failed" "$log" | tail -15; exit 1; fi ;;
  lint) .venv/bin/black --check -q . && .venv/bin/ruff check -q --no-cache datasette tests && .venv/bin/cog --check docs/*.rst >/dev/null && echo "black, ruff and cog clean" ;;
  changelog)
    python3 - <<'PY'
import subprocess, sys
added = [l[1:] for l in subprocess.run(["git", "diff", "HEAD", "--", "docs/changelog.rst"], capture_output=True, text=True).stdout.splitlines() if l.startswith("+") and not l.startswith("+++")]
sys.exit(None if any("range" in l.lower() for l in added) else "docs/changelog.rst doesn't mention range requests")
PY
    ;;
  tests-added) git add -AN tests; git diff HEAD -- tests | grep -qiE "^\+.*(content-range|bytes=)" && echo "range tests added" || { echo "no range tests added under tests/"; exit 1; } ;;
esac
