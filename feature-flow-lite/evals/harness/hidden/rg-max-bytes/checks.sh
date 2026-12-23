#!/bin/bash
# checks.sh <part>: suite | format | changelog | help | completion
set -u
case "$1" in
  suite)
    log=$(mktemp "${TMPDIR:-/tmp}/ff-check.XXXXXX")
    if cargo test -q --workspace >"$log" 2>&1; then echo "$(grep -c "^test result: ok" "$log") test binaries passed"; else grep -E "FAILED|panicked|error(\[|:)" "$log" | head -15; exit 1; fi ;;
  format) cargo fmt --all --check 2>&1 | head -20; exit "${PIPESTATUS[0]}" ;;
  changelog)
    python3 - <<'PY'
import re, sys
top = re.split(r"\n\n\n\d+\.\d+\.\d+ \(", open("CHANGELOG.md").read(), maxsplit=1)[0]
sys.exit(None if "--max-bytes" in top else "no --max-bytes entry in the unreleased section")
PY
    ;;
  help)
    cargo build -q 2>/dev/null
    for page in --help "--generate man"; do
      target/debug/rg $page | tr -d '\\' | grep -q -- "--max-bytes" || { echo "--max-bytes missing from rg $page"; exit 1; }
    done; echo "in --help and the man page" ;;
  completion) grep -q -- "--max-bytes" crates/core/flags/complete/rg.zsh && echo "in the zsh completion" || { echo "--max-bytes missing from complete/rg.zsh"; exit 1; } ;;
esac
