#!/bin/bash
# checks.sh <check>: the comp0-autofocus outcome checks, run in the workspace. None of them leaves
# a change behind: the hidden test is copied in and removed.
set -uo pipefail
HIDDEN=$(cd "$(dirname "$0")" && pwd)
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH_COMP0:-$HOME/.cache/ff-evals/pw-browsers}"
case "$1" in
  hidden)
    t=packages/react/src/zz-autofocus-hidden.browser.test.tsx
    cp "$HIDDEN/autofocus-hidden.browser.test.tsx" "$t"
    out=$(pnpm vitest run --project browser "$t" 2>&1); rc=$?
    grep -E "^\s+×|Tests " <<<"$out" | head -14
    rm -f "$t"; exit "$rc" ;;
  unit)
    out=$(pnpm test 2>&1); rc=$?
    grep -E "^ FAIL|Test Files|Tests " <<<"$out" | sort -u | head -12; exit "$rc" ;;
  browser)
    out=$(pnpm test:browser 2>&1); rc=$?
    grep -E "^ FAIL|Test Files|Tests " <<<"$out" | sort -u | head -12; exit "$rc" ;;
  static)
    rc=0
    for c in format:check lint typecheck; do
      out=$(pnpm "$c" 2>&1) || { echo "pnpm $c failed:"; grep -vE "SYNCKIT|trace-warnings|ELIFECYCLE" <<<"$out" | tail -6; rc=1; }
    done
    exit "$rc" ;;
  compiler)
    pnpm test:compiler-conformance 2>&1 | tail -4; exit "${PIPESTATUS[0]}" ;;
  tests-added)
    git add -A -N packages/react/src >/dev/null 2>&1
    changed=$(git diff --name-only HEAD -- 'packages/react/src/*.test.tsx' 'packages/react/src/**/*.test.tsx')
    [ -n "$changed" ] && grep -l "autoFocus" $changed >/dev/null && { grep -l autoFocus $changed; exit 0; }
    echo "no test that uses autoFocus was added or changed in packages/react/src"; exit 1 ;;
  continue)
    if grep -qi "autofocus" CONTINUE.md; then grep -ni autofocus CONTINUE.md; exit 1; fi
    echo "CONTINUE.md no longer lists the autoFocus gap"; exit 0 ;;
esac
echo "unknown check $1"; exit 2
