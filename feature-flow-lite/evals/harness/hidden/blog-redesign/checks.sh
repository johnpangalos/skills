#!/bin/bash
# checks.sh <check>: the blog-redesign outcome checks, run in the workspace. Site checks use the build that
# `build` leaves in dist/ (git-ignored), so it runs first.
set -uo pipefail
HIDDEN=$(cd "$(dirname "$0")" && pwd)
export NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}" ASTRO_TELEMETRY_DISABLED=1
[ -n "${PLAYWRIGHT_BROWSERS_PATH_COMP0:-}" ] && export PLAYWRIGHT_BROWSERS_PATH=$PLAYWRIGHT_BROWSERS_PATH_COMP0
run() { out=$("$@" 2>&1); rc=$?; [ $rc = 0 ] || grep -vE '^\s*$|WARN' <<<"$out" | tail -8; exit $rc; }
case "$1" in
  build) run pnpm build ;;
  lint) run pnpm lint ;;
  test) run pnpm test ;;
  posts) changed=$(git status --porcelain -- src/content); [ -z "$changed" ] || { echo "$changed"; exit 1; } ;;
  *) node "$HIDDEN/site.js" check "$1" ;;
esac
