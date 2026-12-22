#!/bin/bash
# checks.sh <check>: the comp0-pickers outcome checks, run in the workspace. None of them leaves a
# change behind: hidden tests are copied in and removed, and the build output is git-ignored.
set -uo pipefail
HIDDEN=$(cd "$(dirname "$0")" && pwd)
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH_COMP0:-$HOME/.cache/ff-evals/pw-browsers}"
hidden() { # hidden <project> <files...>
  local project=$1; shift
  for f in "$@"; do cp "$HIDDEN/$f" packages/react/src/; done
  out=$(pnpm vitest run --project "$project" "${@/#/packages/react/src/}" 2>&1); rc=$?
  grep -E "^\s+×|Tests |Error:" <<<"$out" | head -14
  for f in "$@"; do rm -f "packages/react/src/$f"; done
  exit "$rc"
}
run() { out=$(pnpm "$@" 2>&1); rc=$?; grep -E "^ FAIL|Test Files|Tests |Error:|newly compiled|no longer|dist/" <<<"$out" | sort -u | head -12; exit "$rc"; }
case "$1" in
  hidden-keyboard) hidden browser zz-hidden-month.browser.test.tsx zz-hidden-week.browser.test.tsx zz-hidden-year.browser.test.tsx ;;
  hidden-form) hidden browser zz-hidden-form.browser.test.tsx zz-hidden-name.browser.test.tsx ;;
  hidden-composition) hidden unit zz-hidden-composition.test.tsx ;;
  hidden-spec) hidden unit zz-hidden-spec.test.tsx ;;
  unit) run test ;;
  browser) run test:browser ;;
  package) run test:package ;;
  compiler) run test:compiler-smoke ;;
  static)
    rc=0
    for c in format:check lint typecheck; do
      out=$(pnpm "$c" 2>&1) || { echo "pnpm $c failed:"; grep -vE "SYNCKIT|trace-warnings|ELIFECYCLE" <<<"$out" | tail -6; rc=1; }
    done
    exit "$rc" ;;
  tests-added)
    git add -A -N packages/react/src >/dev/null 2>&1
    changed=$(git diff --name-only HEAD -- packages/react/src | grep -E '\.test\.tsx?$'); rc=0
    for n in MonthPicker WeekPicker YearPicker; do
      { [ -n "$changed" ] && grep -lq "$n" $changed; } || { echo "no changed test mentions $n"; rc=1; }
    done
    exit "$rc" ;;
  docs)
    rc=0
    for s in month-picker week-picker year-picker; do
      [ -f "apps/docs/src/content/components/$s.ts" ] || { echo "no docs page for $s"; rc=1; }
    done
    exit "$rc" ;;
esac
echo "unknown check $1"; exit 2
