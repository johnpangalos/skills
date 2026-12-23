#!/bin/bash
# run the hidden transition tests from inside the core package's suite, then remove them
set -u
t=packages/core/test/zz-parallel-hidden.test.ts; cp "$HIDDEN/parallel-hidden.test.ts" "$t"
node_modules/.bin/vitest run --project xstate --no-color "$t" 2>&1 | grep -E "^ *FAIL|Tests|Error:" | cut -c1-600 | sort -u | tail -25; s=${PIPESTATUS[0]}
rm -f "$t"; exit "$s"
