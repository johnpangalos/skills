"""Blind-rank a batch's builds, one or more judges per task, without the Workflow tool.

    python3 prepare_blind.py /tmp/ff-judge results/<batch>
    python3 audit.py results/<batch> --model <id>             # the audits stand in for judge.workflow.js's inspectors
    python3 judge_headless.py /tmp/ff-judge results/<batch> --model <id> [-n 2] [-j 5]

Each judge sees only lettered copies, diffs and the audits' findings (not the arm, cost or hidden
test results), reproduces the claimed defects, and scores every build on one 1-10 scale. Raw verdicts go to
<batch>/judges.json; the printed tables are unblinded with <batch>/blind-mapping.json.
"""
import argparse
import collections
import concurrent.futures as cf
import json
import pathlib
import re
import statistics
import subprocess

from prepare_blind import FULL_COPY
from run import clean_env, isolation

HERE = pathlib.Path(__file__).resolve().parent
PROMPT = """You are the final judge comparing {n} anonymized builds of the same task: a feature change or fix in an existing open-source repo. You don't know who or what built them; don't speculate.

TASK:
{request}

BUILDS (read-only; before building or running one, copy it to a fresh folder under `mktemp -d`; {copies}):
{builds}

Independent reviewers each audited one build (they may be calibrated differently from each other):
{reports}

1. Re-check every must-fix the reviewers claimed by reproducing it yourself, in every build it could apply to, not only the one it was reported on. List each as confirmed or refuted with a one-line reason. Also look for anything important a reviewer missed, and try that in every build too. Of the confirmed ones, put in "serious_defects" those the change adds or leaves against the request and that you would want fixed before merging, by the same bar for every build; "confirmed_defects" holds the rest.
2. Then score every build 1-10 on one shared scale (5 = works with notable gaps, 7 = good, 8 = a maintainer would merge it with at most small edits, 10 = exemplary), weighing correctness and robustness most, then code quality and tests, then docs and fit with the codebase. Don't reward size or features beyond the spec unless they make the result better for its user.

End your answer with one JSON block and nothing after it, every build once, best first:

```json
{{"ranking": [{{"letter": "A", "score": 7.5, "serious_defects": ["..."], "confirmed_defects": ["..."], "refuted_defects": ["..."], "rationale": "..."}}], "verdict": "2-4 sentences on what separates the builds"}}
```"""


# Added when a task is judged by eye. The score then means "would its owner be proud of it", not only "is it correct".
VISUAL = """

THIS TASK IS ABOUT HOW THE RESULT LOOKS. Each build's screenshots are in <letter>-shots/ beside its folder, named page-size-theme, taken the same way for every build{before}. Open every build's screenshots with Read before you score, and compare the same page across builds. Judge design as an experienced designer would: typography, spacing, colour, hierarchy, character, how well it suits {subject}, how finished every page is in both themes and on a phone. Mark down what looks generic, crowded, broken or unreadable. In this task weigh design most, then whether everything still works, then the code. Add two fields to every entry of the ranking, both 1-10: "design" for the look alone and "engineering" for the rest; "score" is your overall verdict."""


LEFT_OUT = "toolchain output and virtualenvs were left out, so rebuild or `uv sync` (with `--frozen` if there is a uv.lock) first"
INSTALLED = ("dependencies are installed, so don't reinstall; each build is over 1 GB, so copy it with `cp -cR` on macOS or "
             "`cp -a --reflink=auto` on Linux, and run one type check at a time")


def judge(dest, sid, request, builds, i, args):
    listing = "\n".join(f"{x}: {dest / sid / x} (diff {dest / sid / (x + '.diff')})" for x in sorted(builds))
    reports = []
    for letter in sorted(builds):
        path = pathlib.Path(builds[letter]["run_dir"]) / "audit.json"
        v = (json.loads(path.read_text()).get("verdict") or {}) if path.exists() else {}
        reports.append({"letter": letter, "must_fix": v.get("must_fix", "no audit"), "nits": v.get("nits", [])})
    prompt = PROMPT.format(n=len(builds), request=request, builds=listing, copies=INSTALLED if sid in FULL_COPY else LEFT_OUT, reports=json.dumps(reports, indent=1))
    if any((dest / sid).glob("*-shots")):
        redesign = (dest / sid / "BEFORE-shots").exists()
        visual = VISUAL.replace("{before}", "; BEFORE-shots/ shows the site it started from" if redesign else "")
        visual = visual.replace("{subject}", "this blog and its writer" if redesign else "what was asked for")
        head, tail = prompt.split("\n\nEnd your answer with one JSON block")
        prompt = head + visual + "\n\nEnd your answer with one JSON block" + tail
    cmd = ["claude", "-p", prompt, *isolation(), "--model", args.model, "--effort", args.effort, "--output-format", "json",
           "--allowedTools", "Bash,Read,Glob,Grep", "--permission-prompts", "none", "--max-budget-usd", str(args.budget),
           "--no-session-persistence", "--add-dir", str(dest / sid)]
    said = ""
    try:
        proc = subprocess.run(cmd, cwd=dest / sid, env=clean_env(), capture_output=True, text=True, timeout=5400)
        said = (proc.stdout + proc.stderr)[-600:]
        result = json.loads(proc.stdout)
        verdict = json.loads(re.findall(r"```json\s*(\{.*\})\s*```", result.get("result") or "", re.S)[-1])
        missing = set(builds) ^ {r["letter"] for r in verdict["ranking"]}
        error = f"letters don't match: {sorted(missing)}" if missing else None
    except (subprocess.TimeoutExpired, json.JSONDecodeError, IndexError, KeyError) as err:
        result, verdict, error = {}, None, f"{err!r}: {said}"
    print(f"{sid} judge {i}: ${round(result.get('total_cost_usd') or 0, 2)} {error or 'ok'}", flush=True)
    return {"scenario": sid, "judge": i, "error": error, "verdict": verdict, "cost_usd": result.get("total_cost_usd"), "report": result.get("result")}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("dest", type=pathlib.Path)
    p.add_argument("batch", type=pathlib.Path)
    p.add_argument("--model", default="opus", help="pin an id: the alias follows the installed CLI")
    p.add_argument("--effort", default="high")
    p.add_argument("--budget", type=float, default=10)
    p.add_argument("-n", "--judges", type=int, default=1)
    p.add_argument("-j", "--jobs", type=int, default=5)
    p.add_argument("--redo-failed", action="store_true", help="rerun only the judges that failed in <batch>/judges.json")
    args = p.parse_args()
    args.dest = args.dest.resolve()
    mapping = json.loads((args.batch / "blind-mapping.json").read_text())
    scenarios = {s["id"]: s for s in json.loads((HERE / "scenarios.json").read_text())["scenarios"]}
    kept = [v for v in json.loads((args.batch / "judges.json").read_text()) if not v["error"]] if args.redo_failed else []
    done = {(v["scenario"], v["judge"]) for v in kept}
    with cf.ThreadPoolExecutor(args.jobs) as pool:
        futures = [pool.submit(judge, args.dest, sid, scenarios[sid]["prompt"], builds, i, args)
                   for sid, builds in mapping.items() for i in range(1, args.judges + 1) if (sid, i) not in done]
        verdicts = kept + [f.result() for f in futures]
    (args.batch / "judges.json").write_text(json.dumps(verdicts, indent=1))
    scores = collections.defaultdict(list)
    for v in verdicts:
        for r in (v["verdict"] or {}).get("ranking", []) if not v["error"] else []:
            scores[(v["scenario"], mapping[v["scenario"]][r["letter"]]["arm"])].append(r["score"])
    arms = sorted({a for _, a in scores})
    print("\n| task | " + " | ".join(arms) + " |\n|---" * 1 + "|---" * len(arms) + "|")
    for sid in mapping:
        print(f"| {sid} | " + " | ".join(f"{statistics.mean(scores[(sid, a)]):.2f}" if scores[(sid, a)] else "-" for a in arms) + " |")
    print("| all | " + " | ".join(f"{statistics.mean([x for (s, b), v in scores.items() if b == a for x in v]):.2f}" for a in arms) + " |")
    failed = [f"{v['scenario']} judge {v['judge']}" for v in verdicts if v["error"]]
    if failed:
        raise SystemExit(f"failed, rerun with --redo-failed: {', '.join(failed)}")


if __name__ == "__main__":
    main()
