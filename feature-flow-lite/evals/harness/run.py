"""Run feature-flow scenarios headlessly and grade them.

    python3 run.py                                   # every scenario, lite-v2 + baseline, 1 rep
    python3 run.py -s discount-codes -a skill,baseline,sonnet-solo -n 3 -j 3
    python3 run.py --dry-run                         # print the claude commands only
    python3 run.py --regrade results/<ts>            # re-apply changed checks to old runs

Each run copies fixtures/shop into a fresh temp git repo (plus the scenario's
overlay and setup), loads the skill the way its arm says (as a plugin with its
named agents, or as a bare project skill, optionally from a git ref), runs
`claude -p` with a stream-json trace, then grades it with grade.py.
Results land in results/<timestamp>/<scenario>/<arm>/rep-<n>/ with a summary.md.
"""

import argparse
import concurrent.futures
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


# Sandbox for local runs (FF_EVALS_SANDBOX=1): the run's Bash can write only its workspace, temp and
# the toolchains' caches, and can't read the repo that holds the hidden tests and the user's projects.
def sandbox_settings():
    home = pathlib.Path.home()
    root = subprocess.run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=HERE, capture_output=True, text=True).stdout.strip()
    darwin_tmp = subprocess.run(["getconf", "DARWIN_USER_TEMP_DIR"], capture_output=True, text=True).stdout.strip()
    write = [tempfile.gettempdir(), "/tmp", "/private/tmp", os.environ.get("GOCACHE"), darwin_tmp,
             str(home / "go/pkg/mod"), str(home / ".cache/uv"), str(home / ".cargo/registry"), str(home / ".cargo/git")]
    return json.dumps({"sandbox": {
        "enabled": True, "autoAllowBashIfSandboxed": True, "allowUnsandboxedCommands": False,
        "filesystem": {"allowWrite": [w for w in write if w], "denyRead": [str(pathlib.Path(root).parent)]},
        "network": {"allowLocalBinding": True, "allowedDomains": [
            "github.com", "proxy.golang.org", "sum.golang.org", "pypi.org", "files.pythonhosted.org",
            "index.crates.io", "static.crates.io", "crates.io",
            "registry.npmjs.org", "registry.yarnpkg.com", "repo.yarnpkg.com"]},
    }})


def isolation():
    """No user settings, plugins, skills or MCP servers in the run: a user-level copy of the skill
    would otherwise load in the baselines."""
    flags = ["--setting-sources", "project,local", "--strict-mcp-config"]
    if os.environ.get("FF_EVALS_SANDBOX"):
        flags += ["--settings", sandbox_settings()]
    return flags


def clean_env():
    """The environment without the calling session's variables."""
    # Locally a run signs in from the keychain, so nothing of the calling session has to stay. A cloud
    # session signs in through its CLAUDE_* and ANTHROPIC_BASE_URL variables, so there only SCRUB goes.
    local = bool(os.environ.get("FF_EVALS_SANDBOX"))
    env = {k: v for k, v in os.environ.items()
           if k not in SCRUB and not (local and k.startswith(("CLAUDE_", "ANTHROPIC_BASE_URL")))}
    if local:
        env["CLAUDE_CODE_TMPDIR"] = tempfile.gettempdir()  # sandboxed Bash uses the harness's temp dir
    return env


def prepare(workspace, scenario, arm):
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
    if not (workspace / ".git").exists():  # a setup that checks out a real repo brings its own history
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=workspace, check=True)
        subprocess.run(git + ["add", "-A"], cwd=workspace, check=True)
        subprocess.run(git + ["commit", "-qm", "fixture", "--allow-empty"], cwd=workspace, check=True)
    with open(workspace / ".git" / "info" / "exclude", "a") as f:
        f.write("__pycache__/\n.claude/\ntarget/\nbin/\nnode_modules/\n")
    if arm["skill"] == "project":
        target = workspace / ".claude" / "skills" / "feature-flow"
        target.mkdir(parents=True)
        shutil.copy(arm["source"] / "SKILL.md", target / "SKILL.md")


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


def limit(key, scenario, arm, default):
    """The arm's limit or the scenario's, whichever is larger, so a big task isn't cut short by an arm's cap."""
    return max(arm.get(key) or 0, scenario.get(key) or 0) or default


def command(scenario, arm, prompt):
    # a plugin-loaded skill is namespaced under its plugin name
    name = arm["source"].name if arm["skill"] else ""
    prefix = {"plugin": f"/{name}:{name} ", "project": f"/{name} "}.get(arm["skill"], "")
    plugin = ["--plugin-dir", str(arm["source"])] if arm["skill"] == "plugin" else []
    for other in arm.get("also_sources", ()):  # plugins the arm's skill hands off to
        plugin += ["--plugin-dir", str(other)]
    return [
        "claude", "-p", prefix + prompt, *plugin, *isolation(),
        "--model", arm["model"], "--effort", arm["effort"],
        "--output-format", "stream-json", "--verbose", "--forward-subagent-text",
        "--permission-mode", "acceptEdits", "--allowedTools", ",".join([TOOLS, *arm.get("extra_tools", ())]), "--permission-prompts", "none",
        "--max-budget-usd", str(limit("budget_usd", scenario, arm, 5)),
        # continuing a finished subagent (SendMessage) needs its transcript on disk
        *(() if arm.get("persist_session") else ("--no-session-persistence",)),
    ]


def run_one(out, scenario, arm_name, arm, rep, prompt, dry_run):
    cmd = command(scenario, arm, prompt)
    if dry_run:
        print(" ".join(repr(c) if " " in c else c for c in cmd))
        return None
    run_dir = out / scenario["id"] / arm_name / f"rep-{rep}"
    run_dir.mkdir(parents=True, exist_ok=True)
    scratch = pathlib.Path(tempfile.mkdtemp(prefix="ff-eval-"))  # outside any repo, so no CLAUDE.md leaks in
    workspace = scratch / "workspace"
    prepare(workspace, scenario, arm)
    env = clean_env()
    env["CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH"] = str(scenario.get("depth", 3))
    env["FEATURE_FLOW_USAGE_LOG"] = str(run_dir / "usage.jsonl")  # read by the plugin's mod, when loaded
    # claude -p stops background subagents 10 minutes after the last turn by default, which cut off
    # slow gatekeepers mid-review. Wait for them; the timeout below still bounds the run.
    env["CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS"] = "0"
    for k, v in (scenario.get("env") or {}).items():  # what the repo needs, e.g. a browser path; the caller's own value wins
        env.setdefault(k, os.path.expanduser(v))
    env.update(arm.get("env") or {})  # an arm's own variables, e.g. to turn on a mod feature for an A/B
    started = time.time()
    with open(run_dir / "trace.jsonl", "w") as trace, open(run_dir / "stderr.txt", "w") as err:
        try:
            subprocess.run(cmd, cwd=workspace, env=env, stdout=trace, stderr=err, timeout=limit("timeout_s", scenario, arm, 2400))
        except subprocess.TimeoutExpired:
            err.write("\nharness: timed out\n")
    # the skill's per-repo project file is kept with the run, out of the build a judge sees
    project_file = workspace / "FEATURE_FLOW.md"
    tracked = subprocess.run(["git", "ls-files", "--error-unmatch", "FEATURE_FLOW.md"], cwd=workspace, capture_output=True).returncode == 0
    if tracked and project_file.exists():  # the repo ships its own: keep a copy, and leave the build's edits to it in the diff
        shutil.copy(project_file, run_dir / "FEATURE_FLOW.md")
    elif project_file.exists():
        shutil.move(project_file, run_dir / "FEATURE_FLOW.md")
    diff = subprocess.run(
        # `git add` exits 1 when the repo ignores .claude itself, which isn't a reason to skip the diff
        "git add -A -N . ':!.claude'; git diff --binary HEAD -- . ':!.claude'",  # binary too: a redesign may add fonts or images
        shell=True, cwd=workspace, capture_output=True, text=True,
    ).stdout
    (run_dir / "diff.patch").write_text(diff)
    (run_dir / "meta.json").write_text(json.dumps({
        "scenario": scenario["id"], "arm": arm_name, "rep": rep, "command": cmd,
        "wall_s": round(time.time() - started, 1), "workspace": str(workspace),
    }, indent=2))
    if "Background tasks still running" in (run_dir / "stderr.txt").read_text(errors="replace"):
        print(f"WARNING {scenario['id']} {arm_name} rep {rep}: background agents were stopped before they finished", flush=True)
    result = grade.grade(run_dir, scenario, arm)
    summary = result["summary"]
    print(f"{scenario['id']:<22} {arm_name:<12} rep {rep}: {summary['passed']}/{summary['total']} checks, ${result['metrics']['cost_usd']}", flush=True)
    return scenario["id"], arm_name, result


def summarize(out, results):
    rows = {}
    for scenario_id, arm_name, result in results:
        rows.setdefault((scenario_id, arm_name), []).append(result)
    lines = [
        "| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |",
        "|---|---|---|---|---|---|---|---|---|",
    ]

    def mean(values):
        values = [v for v in values if v is not None]
        return round(sum(values) / len(values), 2) if values else "-"

    for (scenario_id, arm_name), runs in sorted(rows.items()):
        spawns = "; ".join(", ".join(r["metrics"]["spawns"]) or "none" for r in runs)
        lines.append(
            f"| {scenario_id} | {arm_name} | {len(runs)} "
            f"| {mean([r['summary']['process_pass_rate'] for r in runs])} "
            f"| {mean([r['summary']['outcome_pass_rate'] for r in runs])} "
            f"| {mean([r['metrics']['cost_usd'] for r in runs])} "
            f"| {mean([r['metrics']['opus_share'] for r in runs])} "
            f"| {mean([sum(r['metrics']['main_tool_calls'].values()) for r in runs])} | {spawns} |"
        )
    failures = [
        f"- {sid} / {arm} rep: {e['text']} — {e['evidence']}"
        for sid, arm, r in results for e in r["expectations"] if not e["passed"]
    ]
    text = "\n".join(lines) + "\n\n## Failed checks\n\n" + ("\n".join(failures) or "none") + "\n"
    (out / "summary.md").write_text(text)
    print("\n" + text)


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
    parser.add_argument("--regrade", type=pathlib.Path, metavar="DIR", help="re-grade every run under a results dir and rewrite its summary")
    args = parser.parse_args()
    args.out = args.out.resolve()

    if args.regrade:
        results = []
        for meta_path in sorted(args.regrade.glob("*/*/rep-*/meta.json")):
            meta = json.loads(meta_path.read_text())
            result = grade.grade(meta_path.parent, by_id[meta["scenario"]], config["arms"][meta["arm"]])
            results.append((meta["scenario"], meta["arm"], result))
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
    budget = sum(limit("budget_usd", s, a, 5) for s, _, a, *_ in jobs)
    print(f"{len(jobs)} runs, worst-case spend ${budget} (sum of --max-budget-usd caps) -> {args.out}", file=sys.stderr)

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = [pool.submit(run_one, args.out, s, an, a, rep, p, args.dry_run) for s, an, a, rep, p in jobs]
        results = [f.result() for f in futures]
    if not args.dry_run:
        summarize(args.out, [r for r in results if r])


if __name__ == "__main__":
    main()
