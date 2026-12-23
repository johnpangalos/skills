#!/bin/bash
# cloud_judge.sh <round> <judges>: blind-judge one packed round (cloud-judge/<round>/, made by pack_round.py) in a
# cloud session: rebuild each build from the scenario's setup plus its diff, then run the headless judges.
# Builds are only named by an id here; which setup made which stays on the machine that packed them.
set -euo pipefail
cd "$(dirname "$0")"
round=$1 judges=$2 pack=$PWD/cloud-judge/$1 out=results/judge-$1 model=claude-opus-5-6
scenario=$(cat "$pack/scenario.txt")
export NODE_PATH=${NODE_PATH:-/opt/node22/lib/node_modules} VITEST_MAX_WORKERS=2 ASTRO_TELEMETRY_DISABLED=1
if [ "$scenario" = just-dotenv-attribute ]; then
  # just's own tests need both, and a cloud session sets neither; the path must have no ".." in it
  export USER=${USER:-$(id -un)} XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-$HOME/.cache/ff-evals/run}
  mkdir -p -m 700 "$XDG_RUNTIME_DIR"
fi
if [[ "$scenario" = comp0-* ]]; then
  alias=$HOME/.cache/ff-evals/pw-browsers; mkdir -p "$alias"
  for n in chromium chromium_headless_shell; do
    have=$(ls -d "${PW_INSTALLED:-/opt/pw-browsers}/$n"-[0-9]* 2>/dev/null | sort -V | tail -1)
    [ -n "$have" ] && ln -sfn "$have" "$alias/$n-1255" && ln -sfn "$have" "$alias/$n-1258"
  done
  export PLAYWRIGHT_BROWSERS_PATH=$alias
fi
work=$(mktemp -d /tmp/ff-judge-XXXXXX)
python3 - "$pack" "$work" "$out" "$scenario" <<'P'
import json, pathlib, shutil, subprocess, sys
import run
pack, work, out, sid = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3]), sys.argv[4]
scenario = {s["id"]: s for s in json.loads(pathlib.Path("scenarios.json").read_text())["scenarios"]}[sid]
site = pathlib.Path("hidden/blog-redesign/site.js").resolve()
def shoot(ws, to):
    subprocess.run(["pnpm", "build"], cwd=ws, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(["node", str(site), "shots", str(to)], cwd=ws, check=True)
    if len(list(to.glob("*.png"))) != 14:
        raise SystemExit(f"screenshots missing for {ws}")
if sid == "blog-redesign":
    run.prepare(work / "before", scenario, {"skill": None})
    shoot(work / "before", (work / "before-shots").resolve())
for diff in sorted(pack.glob("*.diff")):
    ws, rep = work / diff.stem, out / sid / diff.stem / "rep-1"
    run.prepare(ws, scenario, {"skill": None})
    subprocess.run(["git", "apply", "--whitespace=nowarn", str(diff)], cwd=ws, check=True)
    changed = subprocess.run(["git", "diff", "--name-only", "HEAD"], cwd=ws, capture_output=True, text=True).stdout.split()
    if (ws / "pnpm-lock.yaml").exists() and "pnpm-lock.yaml" in changed:
        subprocess.run(["pnpm", "install", "--frozen-lockfile", "--prefer-offline"], cwd=ws, stdout=subprocess.DEVNULL)
    rep.mkdir(parents=True, exist_ok=True)
    if sid == "blog-redesign":
        shoot(ws, (rep / "shots").resolve())
    if sid in ("kiln-board", "kipper-lane"):
        subprocess.run(["node", f"hidden/{sid}/app.js", "shots", str(rep / "shots"), str(ws)], check=True)
        if len(list((rep / "shots").glob("*.png"))) < 9:  # 15 when the form can be opened and refuses an overlap
            raise SystemExit(f"screenshots missing for {ws}")
    shutil.copy(diff.with_suffix(".audit.json"), rep / "audit.json")
    (rep / "grading.json").write_text(json.dumps({"metrics": {"cost_usd": 0}, "summary": {"outcome_pass_rate": 0}}))
    (rep / "meta.json").write_text(json.dumps({"scenario": sid, "arm": diff.stem, "rep": 1, "workspace": str(ws)}))
    print("rebuilt", diff.stem, flush=True)
P
python3 prepare_blind.py "$work/blind" "$out"
if [ "$scenario" = blog-redesign ]; then cp -r "$work/before-shots" "$work/blind/$scenario/BEFORE-shots"; fi
python3 judge_headless.py "$work/blind" "$out" --model "$model" -n "$judges" -j "$judges" --budget 25
mkdir -p "cloud-judged/$round"; cp "$out/judges.json" "$out/blind-mapping.json" "cloud-judged/$round/"
rm -rf "$work"; echo "judged $round"
