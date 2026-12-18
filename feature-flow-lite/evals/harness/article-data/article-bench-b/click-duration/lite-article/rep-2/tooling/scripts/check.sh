#!/bin/bash
# scripts/check.sh: every check CI runs, in one command. Exits non-zero when any fails.
# Mirrors tox's py*, typing and the ruff hooks of the style env, using the project's .venv.
# Run by feature-flow's Stop hook on every finish, by CI, and by reviewers, so keep it fast.
set -uo pipefail
cd "$(dirname "$0")/.."
status=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*" >&2; status=1; }; }

run .venv/bin/pytest -q -p no:cacheprovider
run .venv/bin/mypy
# Point pyright at .venv, or --verifytypes checks whichever click is installed system-wide.
run env VIRTUAL_ENV="$PWD/.venv" PATH="$PWD/.venv/bin:$PATH" pyright --ignoreexternal --verifytypes click
run .venv/bin/ruff check
run .venv/bin/ruff format --check

exit $status
