#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Mirrors the tox envs in pyproject.toml (tests, style, typing) using the project's .venv.
# Not covered here: the full Python version matrix, codespell and uv-lock (pre-commit), docs build.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run .venv/bin/pytest -q -p no:cacheprovider
run .venv/bin/ruff check --no-fix
run .venv/bin/ruff format --check
run .venv/bin/mypy
run .venv/bin/pyright --ignoreexternal --verifytypes click

exit $status
