#!/bin/bash
# start.sh: turn on feature-flow's Stop hook for this repo. Run once, from the repo, when a run starts.
# The hook then runs scripts/check.sh whenever the session tries to finish, until it passes.
set -euo pipefail
root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
state="$root/.claude/feature-flow"
mkdir -p "$state/frozen"
touch "$state/active"
echo 0 > "$state/tries"
echo "feature-flow: Stop hook on for $root"
