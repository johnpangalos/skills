#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Mirrors tox envs py*, typing and style (ruff part) from pyproject.toml / .github/workflows.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run .venv/bin/pytest -q --tb=short
run .venv/bin/mypy
run .venv/bin/pyright --ignoreexternal --verifytypes click
run .venv/bin/ruff check --no-fix .
run .venv/bin/ruff format --check .

exit $status
