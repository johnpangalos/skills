#!/bin/bash
# run the hidden list tests from inside the repo's suite (once per JSX runtime set up in vitest.config.ts), then remove them
set -u
t=src/jsx/dom/zz-focus-hidden.test.tsx; cp "$HIDDEN/focus-hidden.test.tsx" "$t"
node_modules/.bin/vp test --run --project main --project jsx-runtime-default --project jsx-runtime-dom --coverage.enabled=false "$t" 2>&1 | grep -E "^ *FAIL|Tests|Error:" | sort -u | tail -25; s=${PIPESTATUS[0]}
rm -f "$t"; exit "$s"
