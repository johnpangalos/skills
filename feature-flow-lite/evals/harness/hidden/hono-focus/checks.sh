#!/bin/bash
# checks.sh <part>: suite | types | static | tests-added
set -u
case "$1" in
  suite)
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    pnpm run -s build >"$log" 2>&1 || { tail -5 "$log"; exit 1; }  # the build tests read dist/
    if node_modules/.bin/vp test --run --project main --project jsx-runtime-default --project jsx-runtime-dom --coverage.enabled=false >"$log" 2>&1; then grep "Tests" "$log"; else grep -E "FAIL|Tests|Error:" "$log" | sort -u | tail -15; exit 1; fi ;;
  types) node_modules/.bin/tsc -p tsconfig.spec.json 2>&1 | tail -10; exit "${PIPESTATUS[0]}" ;;
  static) node_modules/.bin/vp check 2>&1 | tail -12; exit "${PIPESTATUS[0]}" ;;
  tests-added) git diff --stat HEAD -- 'src/jsx/**/*.test.tsx' 'src/jsx/*.test.tsx' | grep -q . && echo "jsx tests added" || { echo "no test added under src/jsx"; exit 1; } ;;
esac
