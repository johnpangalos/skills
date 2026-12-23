#!/bin/bash
# checks.sh <part>: suite | clippy | format | tests | readme
set -u
case "$1" in
  suite)
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    if cargo test -q --all >"$log" 2>&1; then awk '/^test result: ok/ { n += $4 } END { print n " tests passed" }' "$log"; else grep -E "FAILED|panicked|^error|^    [a-z_:]+$" "$log" | sort -u | head -20; exit 1; fi ;;
  clippy)
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    if cargo clippy -q --all --all-targets >"$log" 2>&1; then echo "clippy clean"; else grep -E -A6 "^error" "$log" | head -30; exit 1; fi ;;
  format) cargo fmt --all -- --check 2>&1 | head -20; exit "${PIPESTATUS[0]}" ;;
  tests) n=$(grep -rE "dotenv\(path" tests src --include='*.rs' | wc -l | tr -d ' '); [ "$n" -gt 0 ] && echo "[dotenv(path=...)] is used on $n lines of the tests" || { echo "no test uses [dotenv(path=...)]"; exit 1; } ;;
  readme) grep -qE '^\| *`\[dotenv\(' README.md && echo "in the README's table of attributes" || { echo "[dotenv(...)] isn't in the README's table of attributes"; exit 1; } ;;
esac
