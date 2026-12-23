#!/bin/bash
# cloud_batch.sh <name> <scenario> <arms> <reps> [jobs]: build, probe and audit one batch in a cloud
# session, then leave the gzipped results in cloud-data/<name>/ for the session to commit.
# The workspaces go with the container: rebuild one from the scenario's setup plus diff.patch.
set -uo pipefail
cd "$(dirname "$0")"
name=$1 scenario=$2 arms=$3 reps=$4 jobs=${5:-1}
model=claude-opus-5-6
out=results/$name data=cloud-data/$name
mkdir -p "$data"
{ claude --version; node --version; nproc; free -g | sed -n 2p; } | tee "$data/machine.txt"

# sign-in and model ids, before spending anything: the CLI must run the pinned model, not a fallback
smoke=$(python3 - "$model" <<'P'
import json, subprocess, sys
from run import clean_env, isolation
p = subprocess.run(["claude", "-p", "Reply with OK", *isolation(), "--model", sys.argv[1], "--output-format", "json"],
                   env=clean_env(), capture_output=True, text=True)
try:
    r = json.loads(p.stdout)
    print("ok" if not r["is_error"] and sys.argv[1] in r["modelUsage"] else "FAILED " + p.stdout[-600:])
except (ValueError, KeyError):
    print("FAILED", (p.stdout + p.stderr)[-600:])
P
)
echo "smoke: $smoke"; [ "$smoke" = ok ] || exit 3

if [ "$scenario" = just-dotenv-attribute ]; then
  # just's own tests need both, and a cloud session sets neither; the path must have no ".." in it
  export USER=${USER:-$(id -un)} XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-$HOME/.cache/ff-evals/run}
  mkdir -p -m 700 "$XDG_RUNTIME_DIR"
fi

if [[ "$scenario" = comp0-* ]]; then
  # comp0's Playwright wants Chromium build 1255 (1258 at the pickers' commit); point both at the build the container has
  alias=$HOME/.cache/ff-evals/pw-browsers; mkdir -p "$alias"
  for n in chromium chromium_headless_shell; do
    have=$(ls -d "${PW_INSTALLED:-/opt/pw-browsers}/$n"-[0-9]* 2>/dev/null | sort -V | tail -1)
    [ -n "$have" ] && ln -sfn "$have" "$alias/$n-1255" && ln -sfn "$have" "$alias/$n-1258"
  done
  ls -l "$alias"; export PLAYWRIGHT_BROWSERS_PATH=$alias
fi

if [ "$scenario" = blog-redesign ] || [ "$scenario" = kiln-board ] || [ "$scenario" = kipper-lane ]; then
  export NODE_PATH=${NODE_PATH:-/opt/node22/lib/node_modules}
  node -e 'require("playwright").chromium.launch().then((b) => b.close()).then(() => console.log("playwright: ok"))' || { echo "smoke: FAILED playwright can't start Chromium"; exit 3; }
fi

python3 run.py -s "$scenario" -a "$arms" -n "$reps" -j "$jobs" -o "$out" 2>&1 | tee "$data/results.log"
python3 probes/run_probes.py "$out" 2>&1 | tee "$data/probes.log"
python3 audit.py "$out" --model "$model" -j "$jobs" --budget 10 2>&1 | tee "$data/audit.log"
cp -r "$out/." "$data/"
find "$data" -name '*.jsonl' -exec gzip -f {} +
python3 - "$data" <<'P'
import json, pathlib, sys
runs = sorted(pathlib.Path(sys.argv[1]).glob("*/*/rep-*/meta.json"))
for m in runs:
    g = m.with_name("grading.json"); a = m.with_name("audit.json")
    failed = [e["text"] for e in json.loads(g.read_text())["expectations"] if not e["passed"]] if g.exists() else ["NOT GRADED"]
    verdict = json.loads(a.read_text()).get("verdict") if a.exists() else None
    print(m.parent.relative_to(sys.argv[1]), "failed:", failed, "mergeable:", verdict and verdict["mergeable"])
print(len(runs), "builds")
empty = [str(m.parent) for m in runs if not m.with_name("diff.patch").stat().st_size]
if empty:
    raise SystemExit(f"EMPTY DIFF, the build can't be rebuilt without it: {empty}")
P
