#!/bin/bash
# freeze.sh <test file>...: freeze acceptance tests. From now on they can gain lines but not lose or
# change any: edits that change frozen lines are blocked, and the Stop hook checks every frozen file
# against its snapshot. Freezing is append-only: a file frozen once stays frozen for the run.
set -euo pipefail
root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
state="$root/.claude/feature-flow/frozen"
mkdir -p "$state"
for f in "$@"; do
  abs=$(realpath "$f")
  rel=${abs#"$root"/}
  [ -f "$abs" ] || { echo "freeze: no such file: $f" >&2; exit 1; }
  if [ -e "$state/$rel" ]; then echo "already frozen: $rel"; continue; fi
  mkdir -p "$(dirname "$state/$rel")"
  cp "$abs" "$state/$rel"
  echo "frozen: $rel"
done
