"""Run feature-flow scenarios headlessly and grade them.

    python3 run.py                                   # every scenario, lite-v2 + baseline, 1 rep
    python3 run.py -s discount-codes -a skill,baseline,sonnet-solo -n 3 -j 3
    python3 run.py --dry-run                         # print the claude commands only
    python3 run.py --regrade results/<ts>            # re-apply changed checks to old runs
    python3 run.py -s chi-etag -a lite-v2 -n 1 -o results/b1 --compress   # one run, ready to push

To spread a batch over one cloud session per run, and merge the result branches back, see fanout.py.

Each run copies fixtures/shop into a fresh temp git repo (plus the scenario's
overlay and setup), loads the skill the way its arm says (as a plugin with its
named agents, or as a bare project skill, optionally from a git ref), runs
`claude -p` with a stream-json trace, then grades it with grade.py.
Results land in results/<timestamp>/<scenario>/<arm>/rep-<n>/ with a summary.md. Each run also
saves workspace.bundle, the workspace's final state, so it can be restored after /tmp is gone
(see runs.py).
"""

import argparse
import concurrent.futures
import gzip
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

import grade
import runs as run_files

HERE = pathlib.Path(__file__).resolve().parent
SKILL_DIR = HERE.parent.parent
FIXTURES = HERE / "fixtures"
TOOLS = "Bash,Read,Edit,Write,Glob,Grep,Agent,Skill"

# session-scoped variables that would leak the calling session (or its model
# and effort overrides) into the runs under test
SCRUB = [
    "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_REMOTE_SESSION_ID", "CLAUDE_EFFORT",
    "CLAUDE_CODE_EFFORT_LEVEL", "CLAUDE_CODE_SUBAGENT_MODEL", "CLAUDE_CODE_SUBAGENT_MODEL_FORCE",
    "CLAUDECODE",
]


def prepare(workspace, scenario, arm):
    """Build a run's starting workspace. Returns True when the base is a pinned commit that the
    scenario's setup checked out (and can check out again), False when the harness committed the
    fixture itself."""
    skip = shutil.ignore_patterns("__pycache__", ".ruff_cache")
    if scenario.get("fixture") == "empty":
        workspace.mkdir(parents=True)  # greenfield: an empty repo
    else:
        shutil.copytree(FIXTURES / "shop", workspace, ignore=skip)
    if scenario.get("overlay"):
        shutil.copytree(FIXTURES / "overlays" / scenario["overlay"], workspace, ignore=skip, dirs_exist_ok=True)
    env = dict(os.environ, FIXTURES=str(FIXTURES))
    if scenario.get("setup"):
        subprocess.run(scenario["setup"], shell=True, cwd=workspace, env=env, check=True)
    git = ["git", "-c", "user.name=eval", "-c", "user.email=eval@example.invalid"]
    pinned = (workspace / ".git").exists()  # a setup that checks out a real repo brings its own history
    if not pinned:
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=workspace, check=True)
        subprocess.run(git + ["add", "-A"], cwd=workspace, check=True)
        subprocess.run(git + ["commit", "-qm", "fixture", "--allow-empty"], cwd=workspace, check=True)
    with open(workspace / ".git" / "info" / "exclude", "a") as f:
        f.write("__pycache__/\n.claude/\ntarget/\nbin/\nnode_modules/\n")
    if arm["skill"] == "project":
        target = workspace / ".claude" / "skills" / "feature-flow"
        target.mkdir(parents=True)
        shutil.copy(arm["source"] / "SKILL.md", target / "SKILL.md")
    return pinned


def skill_source(ref, folder=None):
    """A skill folder (default feature-flow-lite) in the working tree, or at a git ref.

    A folder that's no longer in the tree, like the full feature-flow skill, needs a ref."""
    source = (SKILL_DIR.parent / (folder or SKILL_DIR.name)).resolve()
    if not ref:
        return source
    root = pathlib.Path(subprocess.run(
        ["git", "rev-parse", "--show-toplevel"], cwd=HERE, capture_output=True, text=True, check=True,
    ).stdout.strip())
    prefix = source.relative_to(root).as_posix()
    dest = pathlib.Path(tempfile.mkdtemp(prefix="ff-skill-"))
    archive = subprocess.run(["git", "archive", ref, "--", prefix], cwd=root, capture_output=True, check=True).stdout
    subprocess.run(["tar", "-x", "-C", str(dest)], input=archive, check=True)
    return dest / prefix


def customize(source, variant=None, agents=None, mod=False):
    """A temp copy of a skill folder with a variant's files laid over it (variants/<name>/, which
    can replace SKILL.md or add and replace agents), then every agent's model and effort pinned.
    The plugin's mod (hooks/) comes along only for an arm that sets "mod"."""
    dest = pathlib.Path(tempfile.mkdtemp(prefix="ff-skill-custom-")) / source.name
    shutil.copytree(source, dest, ignore=shutil.ignore_patterns("evals", *(() if mod else ("hooks",))))
    if variant:
        shutil.copytree(HERE / "variants" / variant, dest, dirs_exist_ok=True)
        # a variant's REMOVE file lists skill files (one path per line) that the variant drops
        remove = dest / "REMOVE"
        if remove.exists():
            for line in remove.read_text().split():
                (dest / line).unlink()
            remove.unlink()
    for agent in (dest / "agents").glob("*.md") if agents else ():
        # "model"/"effort" pin every agent; "only" pins named agents and wins over the rest
        pin = {k: agents[k] for k in ("model", "effort") if k in agents}
        pin.update((agents.get("only") or {}).get(agent.stem, {}))
        text = agent.read_text()
        for key, value in pin.items():
            text = re.sub(rf"^{key}: .*$", f"{key}: {value}", text, count=1, flags=re.M)
        agent.write_text(text)
    return dest


def command(scenario, arm, prompt):
    # a plugin-loaded skill is namespaced under its plugin name
    name = arm["source"].name if arm["skill"] else ""
    prefix = {"plugin": f"/{name}:{name} ", "project": f"/{name} "}.get(arm["skill"], "")
    plugin = ["--plugin-dir", str(arm["source"])] if arm["skill"] == "plugin" else []
    for other in arm.get("also_sources", ()):  # plugins the arm's skill hands off to
        plugin += ["--plugin-dir", str(other)]
    return [
        "claude", "-p", prefix + prompt, *plugin,
        "--model", arm["model"], "--effort", arm["effort"],
        "--output-format", "stream-json", "--verbose", "--forward-subagent-text",
        "--permission-mode", "acceptEdits", "--allowedTools", ",".join([TOOLS, *arm.get("extra_tools", ())]), "--permission-prompts", "none",
        "--max-budget-usd", str(arm.get("budget_usd") or scenario.get("budget_usd", 5)),
        # continuing a finished subagent (SendMessage) needs its transcript on disk
        *(() if arm.get("persist_session") else ("--no-session-persistence",)),
    ]


def run_one(out, scenario, arm_name, arm, rep, prompt, dry_run, compress=False):
    cmd = command(scenario, arm, prompt)
    if dry_run:
        print(" ".join(repr(c) if " " in c else c for c in cmd))
        return None
    run_dir = out / scenario["id"] / arm_name / f"rep-{rep}"
    run_dir.mkdir(parents=True, exist_ok=True)
    scratch = pathlib.Path(tempfile.mkdtemp(prefix="ff-eval-"))  # outside any repo, so no CLAUDE.md leaks in
    workspace = scratch / "workspace"
    pinned = prepare(workspace, scenario, arm)
    base = run_files.base_commit(workspace)
    env = {k: v for k, v in os.environ.items() if k not in SCRUB}
    env["CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH"] = str(scenario.get("depth", 3))
    env["FEATURE_FLOW_USAGE_LOG"] = str(run_dir / "usage.jsonl")  # read by the plugin's mod, when loaded
    # claude -p stops background subagents 10 minutes after the last turn by default, which cut off
    # slow gatekeepers mid-review. Wait for them; the timeout below still bounds the run.
    env["CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS"] = "0"
    env.update(arm.get("env") or {})  # an arm's own variables, e.g. to turn on a mod feature for an A/B
    started = time.time()
    with open(run_dir / "trace.jsonl", "w") as trace, open(run_dir / "stderr.txt", "w") as err:
        try:
            subprocess.run(cmd, cwd=workspace, env=env, stdout=trace, stderr=err, timeout=arm.get("timeout_s") or scenario.get("timeout_s", 2400))
        except subprocess.TimeoutExpired:
            err.write("\nharness: timed out\n")
    # the skill's per-repo project file is kept with the run, out of the build a judge sees
    project_file = workspace / "FEATURE_FLOW.md"
    if project_file.exists():
        shutil.move(project_file, run_dir / "FEATURE_FLOW.md")
    diff = subprocess.run(
        "git add -A -N . ':!.claude' && git diff HEAD -- . ':!.claude'",
        shell=True, cwd=workspace, capture_output=True, text=True,
    ).stdout
    (run_dir / "diff.patch").write_text(diff)
    wall_s = round(time.time() - started, 1)
    try:  # the final state, untracked files included, so the workspace can be rebuilt elsewhere
        final = run_files.snapshot(workspace, run_dir, base, thin=pinned)
    except subprocess.CalledProcessError as e:
        final = None
        print(f"WARNING {scenario['id']} {arm_name} rep {rep}: no workspace.bundle ({e.stderr or e})", flush=True)
    (run_dir / "meta.json").write_text(json.dumps({
        "scenario": scenario["id"], "arm": arm_name, "rep": rep, "command": cmd,
        "wall_s": wall_s, "workspace": str(workspace),
        "base": base, "final": final, "bundle_thin": pinned,
    }, indent=2))
    if "Background tasks still running" in (run_dir / "stderr.txt").read_text(errors="replace"):
        print(f"WARNING {scenario['id']} {arm_name} rep {rep}: background agents were stopped before they finished", flush=True)
    result = grade.grade(run_dir, scenario, arm)
    if compress:  # traces run to tens of MB; gzipped they fit in a git push
        with open(run_dir / "trace.jsonl", "rb") as src, gzip.open(run_dir / "trace.jsonl.gz", "wb") as dst:
            shutil.copyfileobj(src, dst)
        (run_dir / "trace.jsonl").unlink()
    summary = result["summary"]
    print(f"{scenario['id']:<22} {arm_name:<12} rep {rep}: {summary['passed']}/{summary['total']} checks, ${result['metrics']['cost_usd']}", flush=True)
    return scenario["id"], arm_name, result, json.loads((run_dir / "meta.json").read_text())


def summarize(out, results):
    """Write out/summary.md from (scenario, arm, grading, meta) tuples.

    Outcome checks (hidden tests, the repo's checks, the final answer) hold every arm to the same
    bar; process checks hold a skill arm to its own rules (only those its arm lists in
    scenarios.json under "pipeline_rules"), so the two rates are reported apart and never summed.
    Wall time is meta.json's wall_s: the run's start to its end, subagents included."""
    rows = {}
    for scenario_id, arm_name, result, meta in results:
        rows.setdefault((scenario_id, arm_name), []).append((result, meta))

    def mean(values, digits=2):
        values = [v for v in values if v is not None]
        return round(sum(values) / len(values), digits) if values else "-"

    def wall_min(result, meta):
        wall = result["metrics"].get("wall_s") or (meta or {}).get("wall_s")
        return wall / 60 if wall else None

    def cells(runs):
        return (
            f"{len(runs)} | {mean([r['summary']['outcome_pass_rate'] for r, _ in runs])} "
            f"| {mean([r['summary']['process_pass_rate'] for r, _ in runs])} "
            f"| {mean([r['metrics']['cost_usd'] for r, _ in runs])} "
            f"| {mean([wall_min(r, m) for r, m in runs], 1)}"
        )

    by_arm = {}
    for (_, arm_name), runs in rows.items():
        by_arm.setdefault(arm_name, []).extend(runs)
    lines = [
        "## By arm", "",
        "| arm | runs | outcome | process | cost $ | wall min |",
        "|---|---|---|---|---|---|",
        *(f"| {arm_name} | {cells(runs)} |" for arm_name, runs in sorted(by_arm.items())),
        "", "## By scenario", "",
        "| scenario | arm | runs | outcome | process | cost $ | wall min | opus share | main tool calls | spawns (role:model/effort) |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for (scenario_id, arm_name), runs in sorted(rows.items()):
        spawns = "; ".join(", ".join(r["metrics"]["spawns"]) or "none" for r, _ in runs)
        lines.append(
            f"| {scenario_id} | {arm_name} | {cells(runs)} "
            f"| {mean([r['metrics']['opus_share'] for r, _ in runs])} "
            f"| {mean([sum(r['metrics']['main_tool_calls'].values()) for r, _ in runs])} | {spawns} |"
        )

    def failures(kinds):
        return "\n".join(
            f"- {sid} / {arm} rep {(meta or {}).get('rep', '?')}: {e['text']} — {e['evidence']}"
            for sid, arm, r, meta in sorted(results, key=lambda x: (x[0], x[1], (x[3] or {}).get("rep", 0)))
            for e in r["expectations"] if not e["passed"] and e["text"].split("]")[0].lstrip("[") in kinds
        ) or "none"

    text = (
        "\n".join(lines)
        + "\n\n## Failed outcome checks\n\n" + failures({"outcome", "setup"})
        + "\n\n## Failed process checks\n\n" + failures({"process"}) + "\n"
    )
    (out / "summary.md").write_text(text)
    print("\n" + text)


def load_batch(batch):
    """(scenario, arm, grading, meta) for every graded run under a batch dir, as it stands."""
    out = []
    for meta_path in sorted(pathlib.Path(batch).glob("*/*/rep-*/meta.json")):
        grading = meta_path.parent / "grading.json"
        if grading.exists():
            meta = json.loads(meta_path.read_text())
            out.append((meta["scenario"], meta["arm"], json.loads(grading.read_text()), meta))
    return out


def main():
    config = json.loads((HERE / "scenarios.json").read_text())
    by_id = {s["id"]: s for s in config["scenarios"]}
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("-s", "--scenarios", default=",".join(by_id), help="comma-separated scenario ids")
    parser.add_argument("-a", "--arms", default="lite-v2,baseline", help=f"comma-separated, from {', '.join(config['arms'])}")
    parser.add_argument("-n", "--reps", type=int, default=1)
    parser.add_argument("-j", "--jobs", type=int, default=1, help="runs in parallel (they share one rate limit)")
    parser.add_argument("-o", "--out", type=pathlib.Path, default=HERE / "results" / time.strftime("%Y%m%d-%H%M%S"))
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--compress", action="store_true", help="gzip each trace after grading (for pushing results to a branch)")
    parser.add_argument("--regrade", type=pathlib.Path, metavar="DIR", help="re-grade every run under a results dir and rewrite its summary")
    args = parser.parse_args()
    args.out = args.out.resolve()

    if args.regrade:
        results = []
        for meta_path in sorted(args.regrade.glob("*/*/rep-*/meta.json")):
            meta = json.loads(meta_path.read_text())
            result = grade.grade(meta_path.parent, by_id[meta["scenario"]], config["arms"][meta["arm"]])
            results.append((meta["scenario"], meta["arm"], result, meta))
        summarize(args.regrade, results)
        return

    for name in args.arms.split(","):
        arm = config["arms"][name]
        if arm["skill"]:
            arm["source"] = skill_source(arm.get("ref"), arm.get("folder"))
            if arm.get("variant") or arm.get("agents") or arm["skill"] == "plugin":
                arm["source"] = customize(arm["source"], arm.get("variant"), arm.get("agents"), arm.get("mod", False))
            arm["also_sources"] = [
                customize(skill_source(None, folder), None, arm.get("agents"), arm.get("mod", False))
                for folder in arm.get("also", ())
            ]
    jobs = []
    for sid in args.scenarios.split(","):
        scenario = by_id[sid]
        prompt = scenario.get("prompt") or by_id[scenario["prompt_from"]]["prompt"]
        for arm_name in args.arms.split(","):
            for rep in range(1, args.reps + 1):
                jobs.append((scenario, arm_name, config["arms"][arm_name], rep, prompt))
    budget = sum(a.get("budget_usd") or s.get("budget_usd", 5) for s, _, a, *_ in jobs)
    print(f"{len(jobs)} runs, worst-case spend ${budget} (sum of --max-budget-usd caps) -> {args.out}", file=sys.stderr)

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = [pool.submit(run_one, args.out, s, an, a, rep, p, args.dry_run, args.compress) for s, an, a, rep, p in jobs]
        results = [f.result() for f in futures]
    if not args.dry_run:
        summarize(args.out, [r for r in results if r])


if __name__ == "__main__":
    main()
