#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Mirrors tox's py3.x, style (ruff part of pre-commit) and typing envs, using .venv.
# Run by feature-flow's Stop hook on every finish, by CI, and by reviewers, so keep it fast.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run .venv/bin/pytest -q -p no:randomly
run .venv/bin/ruff check --no-fix
run .venv/bin/ruff format --check
run .venv/bin/mypy
# pyright resolves `click` from the active environment; without these it checks a system copy.
export VIRTUAL_ENV="$PWD/.venv" PATH="$PWD/.venv/bin:$PATH"
run .venv/bin/pyright --ignoreexternal --verifytypes click

exit $status
