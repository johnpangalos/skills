#!/bin/bash
# run the hidden before_swap tests from inside the repo's suite, in both connection modes CI covers, then remove them
set -u
t=tests/test_zz_before_swap_hidden.py; cp "$HIDDEN/test_before_swap_hidden.py" "$t"
s=0
for mode in "" --sqlite-autocommit; do
  .venv/bin/pytest -q -p no:cacheprovider $mode "$t" 2>&1 | grep -E "^(FAILED|ERROR|E  )|passed|failed" | tail -25
  [ "${PIPESTATUS[0]}" = 0 ] || s=1
done
rm -f "$t"; exit "$s"
