#!/bin/bash
# repair_comp0.sh: for a cloud batch run before run.py learned that comp0 tracks FEATURE_FLOW.md and
# ignores .claude. Puts the file back, saves the build's real diff, redoes the audit that saw a deletion.
set -uo pipefail
cd "$(dirname "$0")"
for run in results/c0-*/comp0-autofocus/*/rep-1; do
  name=$(cut -d/ -f2 <<<"$run"); data=cloud-data/$name/${run#results/$name/}
  ws=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['workspace'])" "$run/meta.json")
  [ -d "$ws" ] || { echo "REPAIR FAILED $name: workspace $ws is gone"; exit 1; }
  [ -e "$ws/FEATURE_FLOW.md" ] || cp "$run/FEATURE_FLOW.md" "$ws/FEATURE_FLOW.md" || exit 1
  (cd "$ws" && { git add -A -N . ':!.claude' 2>/dev/null; git diff HEAD -- . ':!.claude'; }) > "$run/diff.patch"
  [ -s "$run/diff.patch" ] || { echo "REPAIR FAILED $name: still no diff"; exit 1; }
  grep -q '^deleted file.*' "$run/diff.patch" && grep -A1 '^diff --git a/FEATURE_FLOW.md' "$run/diff.patch" | grep -q deleted && { echo "REPAIR FAILED $name: FEATURE_FLOW.md still deleted"; exit 1; }
  python3 audit.py "results/$name" --model claude-opus-5-6 --redo 2>&1 | tail -8
  HIDDEN=$PWD/hidden/comp0-autofocus; (cd "$ws" && bash "$HIDDEN/checks.sh" static; echo "static rc $?") | tee "$run/static-after-repair.txt"
  python3 -c "import json,sys;assert json.load(open(sys.argv[1])).get('verdict')" "$run/audit.json" || { echo "REPAIR FAILED $name: no audit verdict"; exit 1; }
  cp "$run/diff.patch" "$run/audit.json" "$run/static-after-repair.txt" "$data/"; touch "$data/REPAIRED"
  echo "REPAIR OK $name: $(grep -c '^diff --git' "$run/diff.patch") files in the diff"
done
