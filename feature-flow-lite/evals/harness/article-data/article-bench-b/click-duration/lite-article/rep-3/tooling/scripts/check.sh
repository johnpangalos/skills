#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Mirrors the tox envs in pyproject.toml (tests, typing, and the ruff hooks from style)
# using the project virtualenv in .venv. Run by feature-flow's Stop hook, by CI and by reviewers.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run .venv/bin/pytest -q
run .venv/bin/mypy
run .venv/bin/pyright --ignoreexternal --verifytypes click
run .venv/bin/ruff check --no-fix
run .venv/bin/ruff format --check

exit $status
