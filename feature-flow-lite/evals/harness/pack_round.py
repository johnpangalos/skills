"""Pack builds for blind judging in the cloud: pack_round.py <round> <rep dir> [<rep dir> ...]

Writes cloud-judge/<round>/ with each build's diff and audit verdict under a shuffled id, and keeps which id is
which setup in results/rounds/<round>.json (git-ignored), so the session that judges can't look it up."""

import hashlib
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent


def main(name, *dirs):
    dirs = sorted((pathlib.Path(d).resolve() for d in dirs), key=lambda d: hashlib.sha256(f"{name}{d}".encode()).hexdigest())
    pack = HERE / "cloud-judge" / name
    pack.mkdir(parents=True, exist_ok=True)
    key, scenarios = {}, set()
    for i, d in enumerate(dirs, 1):
        meta = json.loads((d / "meta.json").read_text())
        scenarios.add(meta["scenario"])
        (pack / f"build-{i}.diff").write_bytes((d / "diff.patch").read_bytes())
        (pack / f"build-{i}.audit.json").write_text(json.dumps({"verdict": json.loads((d / "audit.json").read_text())["verdict"]}))
        key[f"build-{i}"] = {"arm": meta["arm"], "run_dir": str(d)}
    (scenario,) = scenarios
    (pack / "scenario.txt").write_text(scenario + "\n")
    (HERE / "results" / "rounds").mkdir(exist_ok=True)
    (HERE / "results" / "rounds" / f"{name}.json").write_text(json.dumps(key, indent=2))


if __name__ == "__main__":
    main(*sys.argv[1:])
