#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Mirrors tox's py*, typing and style envs using the project's .venv. The docs build
# (tox -e docs) and the uv-lock/codespell pre-commit hooks need network or extra groups,
# so they stay in CI.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run .venv/bin/pytest -q -p no:cacheprovider
run .venv/bin/mypy
run .venv/bin/pyright --ignoreexternal --verifytypes click
# pyproject sets ruff `fix = true`; --no-fix makes this a check, not an edit.
run .venv/bin/ruff check --no-fix
run .venv/bin/ruff format --check

exit $status
