"""Check a task before spending on builds: its reference has to pass every check, and the untouched repo has to fail the hidden tests.

    python3 check_reference.py <scenario> [<scenario> ...]     # run it where the builds will run, tools differ
"""
import concurrent.futures as cf
import json
import os
import pathlib
import subprocess
import sys
import tempfile

import run

HERE = pathlib.Path(__file__).resolve().parent


def check(sid, scenario):
    hidden = HERE / "hidden" / sid
    ws = pathlib.Path(tempfile.mkdtemp(prefix="ff-ref-")) / "workspace"
    run.prepare(ws, scenario, {"skill": None})
    env = dict(os.environ, HIDDEN=str(hidden))
    for k, v in (scenario.get("env") or {}).items():
        env.setdefault(k, os.path.expanduser(v))

    def cmd(c):
        p = subprocess.run(c["cmd"], shell=True, cwd=ws, env=env, capture_output=True, text=True)
        return p.returncode == 0, (p.stdout + p.stderr).strip()[-700:]

    lines = [f"## {sid}"]
    ok, _ = cmd(scenario["checks"][0])
    good = not ok
    lines.append(f"untouched repo fails '{scenario['checks'][0]['name']}': {not ok}")
    if (hidden / "reference.patch").exists():
        subprocess.run(["git", "apply", str(hidden / "reference.patch")], cwd=ws, check=True)
    else:
        subprocess.run(["cp", "-r", f"{hidden}/reference/.", "."], cwd=ws, check=True)
    for c in scenario["checks"]:
        ok, out = cmd(c)
        good &= ok
        lines.append(f"{'ok  ' if ok else 'FAIL'} {c['name']}" + ("" if ok else f"\n{out}"))
    return good, "\n".join(lines)


if __name__ == "__main__":
    by_id = {s["id"]: s for s in json.loads((HERE / "scenarios.json").read_text())["scenarios"]}
    with cf.ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda s: check(s, by_id[s]), sys.argv[1:]))
    print("\n".join(text for _, text in results))
    sys.exit(not all(good for good, _ in results))
