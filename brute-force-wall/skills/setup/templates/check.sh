#!/bin/sh
# The cheap checks brute-force-wall's Stop hook runs every time Claude tries to end a turn.
# Keep the whole script under about 2 minutes: it runs every turn. Slow suites belong in CI.
# brute-force-wall:setup fills in the repo's own commands below. Any failure fails the script.
set -e
cd "$(dirname "$0")/.."
# {{CHECKS}}: one command per line, cheapest first, e.g.
# pnpm lint
# pnpm typecheck
# pnpm test
