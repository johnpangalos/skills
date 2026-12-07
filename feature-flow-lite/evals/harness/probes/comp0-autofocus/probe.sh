#!/bin/bash
# probe.sh <build dir>: prints "pass/total failing...". Runs in place (the workspace holds the
# install), with the probe file copied in under a zz_ name and removed afterwards.
set -u
here=$(cd "$(dirname "$0")" && pwd)
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH_COMP0:-$HOME/.cache/ff-evals/pw-browsers}"
t="$1/packages/react/src/zz-probe-autofocus.browser.test.tsx"
j=$(mktemp)
cp "$here/probe.browser.test.tsx" "$t"
(cd "$1" && pnpm vitest run --project browser "$t" --reporter=json --outputFile="$j" >/dev/null 2>&1)
rm -f "$t"
python3 - "$j" <<'PY'
import json, sys
try:
    d = json.load(open(sys.argv[1]))
    tests = [a for f in d["testResults"] for a in f["assertionResults"]]
except Exception:
    print("0/0 probe-did-not-run"); sys.exit()
ok = [t for t in tests if t["status"] == "passed"]
bad = [t["title"].split(":")[0] for t in tests if t["status"] != "passed"]
print(f"{len(ok)}/{len(tests)} " + " ".join(bad))
PY
rm -f "$j"
