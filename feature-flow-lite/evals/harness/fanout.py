"""Spread a batch over one cloud session per run, then merge the result branches back.

    python3 fanout.py specs -b 1209-roles -s chi-etag,click-duration -a lite-shipped-0.6,lite-no-roles -n 5
    python3 fanout.py specs ... --dry-run          # also print each run's claude command to stderr (nothing runs)
    python3 fanout.py collect -b 1209-roles        # fetch claude/ff-evals-1209-roles-* into results/1209-roles/
    python3 fanout.py collect -b 1209-roles --regrade

Why one session per run: many runs on one 4-CPU machine slow each other (builds and test suites
contend), and a cloud session's background commands stop after 2 hours. Each session runs one
`run.py -n 1 -j 1`, so the usual setup scripts (cached, locked clones) build its workspace, and it
pushes its results/ folder to its own branch.

`specs` writes the sessions to start as JSON: title, prompt, outcome_branch, source_url and
source_revision, one per task x arm x rep. Hand each to create_session (or paste the prompt into
a new session on that branch). It starts nothing and bills nothing. The sessions check out
source_revision, so push the harness (arms, variants, scenarios) before you start them.

`collect` fetches every branch named claude/ff-evals-<batch>-* (or --prefix / --branches), takes
each run dir the branch added under harness/results/ (any batch folder, so branches pushed by hand
work too), and copies it to results/<batch>/<scenario>/<arm>/rep-<n>/, numbering reps per
scenario and arm in branch order so they don't collide. meta.json gets the new rep and a
"collected_from" record; results/<batch>/collected.json lists every copy, and a branch commit
already collected is skipped, so collect can be re-run as more sessions finish. It then writes
summary.md from the runs' grading.json (or re-grades them first with --regrade).
"""

import argparse
import io
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

import grade
import run

HERE = pathlib.Path(__file__).resolve().parent
BRANCH_PREFIX = "claude/ff-evals-"


def sh(args, cwd=HERE, **kw):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, check=True, **kw).stdout.strip()


def repo_root():
    return pathlib.Path(sh(["git", "rev-parse", "--show-toplevel"]))


def harness_prefix():
    return HERE.relative_to(repo_root()).as_posix()


def slug(text):
    return re.sub(r"[^A-Za-z0-9._-]+", "-", text).strip("-")


def github_url(remote="origin"):
    url = sh(["git", "remote", "get-url", remote])
    match = re.search(r"github\.com[/:]([^/]+/[^/]+?)(\.git)?$", url)
    return f"https://github.com/{match.group(1)}" if match else url


def branch_name(batch, scenario, arm, rep):
    return f"{BRANCH_PREFIX}{slug(batch)}-{slug(scenario)}-{slug(arm)}-r{rep}"


PROMPT = """\
You are one run of the feature-flow-lite eval batch `{batch}`: scenario `{scenario}`, arm `{arm}`, run {rep}. Do exactly the steps below. Don't edit any harness file, and don't start a second copy of the run.

1. Run this from `{harness}` **in the background** (a foreground command stops after 10 minutes; a background one may run up to 2 hours, and the arm stops itself sooner):

   ```
   python3 run.py -s {scenario} -a {arm} -n 1 -j 1 -o results/{batch} --compress
   ```

   Wait for it to exit: you're notified when it does. Don't poll it with sleep. It builds the workspace with the scenario's setup script, runs `claude -p` under the arm, grades the run, saves the workspace's final state to `workspace.bundle`, and gzips the trace.
2. Check that `{harness}/results/{batch}/{scenario}/{arm}/rep-1/` holds `meta.json`, `grading.json`, `trace.jsonl.gz`, `diff.patch` and `workspace.bundle`. If the run failed before writing some of them, commit what's there anyway and say what's missing. Don't commit any file over 90 MB; name it in your reply instead.
3. Commit only that results folder and push it to its own branch:

   ```
   git add -f {harness}/results/{batch}   # results/ is gitignored
   git commit -m "ff-evals {batch}: {scenario} / {arm} run {rep}"
   git push -u origin HEAD:{branch}
   ```

   Retry the push up to 4 times on a network error. Don't open a pull request.
4. Reply with the one line `run.py` printed for the run (checks passed and cost), and the run's wall time from `meta.json`.
"""


def specs(args, config):
    by_id = {s["id"]: s for s in config["scenarios"]}
    scenarios, arms = args.scenarios.split(","), args.arms.split(",")
    for sid in scenarios:
        if sid not in by_id:
            sys.exit(f"unknown scenario {sid}")
    for arm in arms:
        if arm not in config["arms"]:
            sys.exit(f"unknown arm {arm}")
        grade.pipeline_rules_for(config["arms"][arm])  # fails early on a bad "pipeline_rules"
    revision = args.revision or sh(["git", "rev-parse", "HEAD"])
    revision = sh(["git", "rev-parse", f"{revision}^{{commit}}"])
    pushed = subprocess.run(["git", "branch", "-r", "--contains", revision], cwd=HERE, capture_output=True, text=True).stdout.strip()
    if not pushed:
        print(f"warning: {revision[:10]} is on no remote branch; push it before starting the sessions", file=sys.stderr)
    out = []
    for sid in scenarios:
        for arm in arms:
            for rep in range(args.start_rep, args.start_rep + args.reps):
                branch = branch_name(args.batch, sid, arm, rep)
                out.append({
                    "title": f"ff-evals {args.batch}: {sid} / {arm} run {rep}",
                    "outcome_branch": branch,
                    "source_url": args.source_url or github_url(),
                    "source_revision": revision,
                    "prompt": PROMPT.format(batch=args.batch, scenario=sid, arm=arm, rep=rep, branch=branch, harness=harness_prefix()),
                    "batch": args.batch, "scenario": sid, "arm": arm, "rep": rep,
                })
    text = json.dumps(out, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n")
    print(text)
    cap = sum(config["arms"][s["arm"]].get("budget_usd") or by_id[s["scenario"]].get("budget_usd", 5) for s in out)
    print(f"{len(out)} sessions, worst-case spend ${cap} (sum of --max-budget-usd caps)"
          + (f" -> {args.out}" if args.out else ""), file=sys.stderr)
    if args.dry_run:
        # the claude command each session's run.py would run, from run.py's own --dry-run (no claude call)
        for sid in scenarios:
            subprocess.run([sys.executable, str(HERE / "run.py"), "-s", sid, "-a", ",".join(arms), "-n", "1", "--dry-run"],
                           cwd=HERE, check=True, stdout=sys.stderr)


def natural(text):
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", text)]


def list_branches(args):
    if args.branches:
        return args.branches.split(",")
    prefix = args.prefix or f"{BRANCH_PREFIX}{slug(args.batch)}-"
    heads = sh(["git", "ls-remote", "--heads", args.remote, f"refs/heads/{prefix}*"])
    return sorted((line.split("refs/heads/", 1)[1] for line in heads.splitlines() if line), key=natural)


def run_dirs(ref, prefix):
    """Run dirs (with meta.json) that `ref` added under the harness's results/, against its merge
    base with HEAD."""
    base = subprocess.run(["git", "merge-base", "HEAD", ref], cwd=HERE, capture_output=True, text=True).stdout.strip()
    if base:
        added = sh(["git", "diff", "--name-only", "--diff-filter=A", base, ref, "--", f"{prefix}/results"], cwd=repo_root()).splitlines()
    else:  # unrelated history: take every run in the branch
        added = sh(["git", "ls-tree", "-r", "--name-only", ref, "--", f"{prefix}/results"], cwd=repo_root()).splitlines()
    return sorted({p.rsplit("/", 1)[0] for p in added if p.endswith("/meta.json")}, key=natural)


def extract(ref, path, dest):
    data = subprocess.run(["git", "archive", "--format=tar", ref, "--", path], cwd=repo_root(), capture_output=True, check=True).stdout
    with tempfile.TemporaryDirectory() as tmp:
        with tarfile.open(fileobj=io.BytesIO(data)) as tar:
            tar.extractall(tmp)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(pathlib.Path(tmp) / path, dest)


def collect(args, config):
    out = (args.out or HERE / "results" / slug(args.batch)).resolve()
    out.mkdir(parents=True, exist_ok=True)
    ledger_path = out / "collected.json"
    ledger = json.loads(ledger_path.read_text()) if ledger_path.exists() else []
    seen = {(e["commit"], e["path"]) for e in ledger}
    prefix = harness_prefix()
    branches = list_branches(args)
    if not branches:
        sys.exit(f"no branches to collect from {args.remote}")
    added = []
    for branch in branches:
        local = f"refs/ff-collect/{branch}"
        sh(["git", "fetch", "-q", "--no-tags", args.remote, f"+refs/heads/{branch}:{local}"])
        commit = sh(["git", "rev-parse", local])
        dirs = run_dirs(local, prefix)
        if not dirs:
            print(f"{branch}: no run dirs", file=sys.stderr)
        for path in dirs:
            if (commit, path) in seen:
                continue
            meta = json.loads(sh(["git", "show", f"{local}:{path}/meta.json"], cwd=repo_root()))
            if meta["scenario"] not in {s["id"] for s in config["scenarios"]} or meta["arm"] not in config["arms"]:
                print(f"{branch}: {path} is {meta['scenario']} / {meta['arm']}, which scenarios.json doesn't know; collected anyway",
                      file=sys.stderr)
            arm_dir = out / meta["scenario"] / meta["arm"]
            taken = [int(p.name.split("-")[1]) for p in arm_dir.glob("rep-*")] if arm_dir.exists() else []
            rep = max(taken, default=0) + 1
            dest = arm_dir / f"rep-{rep}"
            extract(local, path, dest)
            source = {"branch": branch, "commit": commit, "path": path, "rep": meta.get("rep")}
            meta.update(rep=rep, collected_from=source)
            (dest / "meta.json").write_text(json.dumps(meta, indent=2))
            entry = dict(source, dest=str(dest.relative_to(out)))
            ledger.append(entry)
            added.append(entry)
            print(f"{branch} {commit[:8]}: {path.split('/results/', 1)[-1]} -> {entry['dest']}")
    ledger_path.write_text(json.dumps(ledger, indent=2) + "\n")
    print(f"{len(added)} runs collected ({len(ledger)} in {out.name})", file=sys.stderr)
    by_id = {s["id"]: s for s in config["scenarios"]}
    if args.regrade:
        results = []
        for meta_path in sorted(out.glob("*/*/rep-*/meta.json")):
            meta = json.loads(meta_path.read_text())
            result = grade.grade(meta_path.parent, by_id[meta["scenario"]], config["arms"][meta["arm"]])
            results.append((meta["scenario"], meta["arm"], result, meta))
    else:
        results = run.load_batch(out)
    run.summarize(out, results)


def main():
    config = json.loads((HERE / "scenarios.json").read_text())
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("specs", help="write the session specs for scenarios x arms x reps")
    p.add_argument("-b", "--batch", required=True, help="batch name: the results folder and part of every branch name")
    p.add_argument("-s", "--scenarios", required=True, help="comma-separated scenario ids")
    p.add_argument("-a", "--arms", required=True, help="comma-separated arm names")
    p.add_argument("-n", "--reps", type=int, default=1)
    p.add_argument("--start-rep", type=int, default=1, help="first rep number in branch names (to add reps to a batch)")
    p.add_argument("--revision", help="commit the sessions check out (default HEAD; it must be pushed)")
    p.add_argument("--source-url", help="repo URL for the sessions (default: origin's GitHub URL)")
    p.add_argument("-o", "--out", type=pathlib.Path, help="also write the specs to this JSON file")
    p.add_argument("--dry-run", action="store_true", help="also print each run's claude command (to stderr) via run.py --dry-run")
    p = sub.add_parser("collect", help="merge result branches into results/<batch>/")
    p.add_argument("-b", "--batch", required=True)
    p.add_argument("--prefix", help=f"branch name prefix to collect (default {BRANCH_PREFIX}<batch>-)")
    p.add_argument("--branches", help="comma-separated branch names, instead of a prefix")
    p.add_argument("--remote", default="origin", help="remote name, URL or path to fetch from")
    p.add_argument("-o", "--out", type=pathlib.Path, help="batch dir (default results/<batch>)")
    p.add_argument("--regrade", action="store_true", help="re-grade every run (restoring workspaces from their bundles) before summarizing")
    args = parser.parse_args()
    (specs if args.cmd == "specs" else collect)(args, config)


if __name__ == "__main__":
    main()
