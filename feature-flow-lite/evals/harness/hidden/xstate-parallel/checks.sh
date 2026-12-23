#!/bin/bash
# checks.sh <part>: suite | types | static | tests-added | changeset
set -u
base=d8efa4e4cbaf  # not HEAD, in case the work was committed
case "$1" in
  suite)
    # declarations.test.ts only checks emitted types and takes over a minute; the type check covers it
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    if node_modules/.bin/vitest run --project xstate --no-color --exclude '**/declarations.test.ts' >"$log" 2>&1; then grep "Tests" "$log"; else grep -E "FAIL|Tests|Error:" "$log" | sort -u | tail -15; exit 1; fi ;;
  types) { node_modules/.bin/tsc && node scripts/typecheck-fsm-only.mjs; } 2>&1 | tail -10; exit "${PIPESTATUS[0]}" ;;
  static)
    {
      lint="node_modules/.bin/oxlint --quiet --report-unused-disable-directives-severity=error --ignore-pattern=.claude"
      $lint && $lint -c .oxlintrc.templates.json templates && node_modules/.bin/oxfmt --check . '!.claude'
    } 2>&1 | tail -12; exit "${PIPESTATUS[0]}" ;;
  tests-added)
    { git diff --name-only "$base"; git ls-files --others --exclude-standard; } | grep -E '^packages/core/test/.*\.tsx?$' && echo "core tests added" || { echo "no test added under packages/core/test"; exit 1; } ;;
  changeset)
    for f in $({ git diff --name-only "$base"; git ls-files --others --exclude-standard; } | grep -E '^\.changeset/.*\.md$'); do
      grep -qE "^['\"]xstate['\"]: *patch" "$f" && echo "changeset added" && exit 0
    done
    echo "no patch changeset for xstate"; exit 1 ;;
esac
