#!/bin/bash
# run the hidden Range tests from inside the repo's suite, then remove them
set -u
t=tests/test_zz_range_hidden.py; cp "$HIDDEN/test_range_hidden.py" "$t"
.venv/bin/pytest -q -p no:cacheprovider "$t" 2>&1 | grep -E "^(FAILED|ERROR|E  )|passed|failed" | tail -25; s=${PIPESTATUS[0]}
rm -f "$t"; exit "$s"
