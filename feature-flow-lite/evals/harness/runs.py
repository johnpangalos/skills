"""Shared helpers for a finished run's files: its trace and its workspace.

A run dir (results/<batch>/<scenario>/<arm>/rep-<n>/) holds:
  trace.jsonl or trace.jsonl.gz   the stream-json trace (gzipped when pushed to a branch)
  meta.json                       scenario, arm, rep, wall_s, workspace path, and the workspace's
                                  base commit
  workspace.bundle                the workspace's final state as one commit on top of its base,
                                  untracked files included (ignored build output is not)

The workspace itself lives in /tmp and is gone once its machine is (a cloud session's always is).
`workspace()` returns it when it still exists and otherwise restores it from the bundle, so
grade.py, hidden_cases.py and prepare_blind.py work on a batch collected from other machines.
"""

import gzip
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
BUNDLE = "workspace.bundle"
FINAL_REF = "refs/ff-eval/final"
GIT = ["git", "-c", "user.name=eval", "-c", "user.email=eval@example.invalid"]


def trace_path(run_dir):
    run_dir = pathlib.Path(run_dir)
    plain = run_dir / "trace.jsonl"
    return plain if plain.exists() or not (run_dir / "trace.jsonl.gz").exists() else run_dir / "trace.jsonl.gz"


def open_trace(path):
    """Open a trace for reading as text, gzipped or not. Takes a run dir or a trace path."""
    path = pathlib.Path(path)
    if path.is_dir():
        path = trace_path(path)
    if path.suffix == ".gz":
        return gzip.open(path, "rt", encoding="utf-8", errors="replace")
    return open(path, encoding="utf-8", errors="replace")


def git(args, cwd, **kw):
    return subprocess.run(GIT + args, cwd=cwd, capture_output=True, text=True, check=True, **kw).stdout.strip()


def base_commit(workspace):
    out = subprocess.run(["git", "rev-parse", "HEAD"], cwd=workspace, capture_output=True, text=True)
    return out.stdout.strip() if out.returncode == 0 else None


def snapshot(workspace, run_dir, base, thin):
    """Save the workspace's final state to run_dir/workspace.bundle, without touching the workspace.

    The state becomes one commit whose tree is everything `git add -A` would stage (tracked and
    untracked files, ignored ones left out), on top of whatever HEAD is now (the base, plus any
    commits the run made). A thin bundle holds only what's new since `base`: use it when the base
    is a pinned commit the scenario's setup can check out again. Otherwise (a fixture repo the
    harness committed itself, whose hash changes with the time) the bundle holds the whole history.
    Returns the final commit's hash, or None when there was nothing to save."""
    workspace, run_dir = pathlib.Path(workspace), pathlib.Path(run_dir)
    head = base_commit(workspace)
    if not head:
        return None
    # stage into a scratch index, so the workspace's own index (and so its diff) stays as it was
    index = workspace / ".git" / "ff-eval-index"
    env = dict(os.environ, GIT_INDEX_FILE=str(index))
    if (workspace / ".git" / "index").exists():
        shutil.copy(workspace / ".git" / "index", index)
    try:
        git(["add", "-A", "--", ".", ":!.claude"], workspace, env=env)
        tree = git(["write-tree"], workspace, env=env)
    finally:
        index.unlink(missing_ok=True)
    final = git(["commit-tree", tree, "-p", head, "-m", "ff-eval: final workspace state"], workspace)
    git(["update-ref", FINAL_REF, final], workspace)
    spec = [f"{base}..{FINAL_REF}"] if thin and base else [FINAL_REF]
    subprocess.run(["git", "bundle", "create", "-q", str(run_dir / BUNDLE), *spec], cwd=workspace,
                   capture_output=True, check=True)
    return final


def restore_root():
    return pathlib.Path(os.environ.get("FF_EVALS_RESTORED", pathlib.Path(tempfile.gettempdir()) / "ff-eval-restored"))


def scenario_for(meta):
    config = json.loads((HERE / "scenarios.json").read_text())
    return next(s for s in config["scenarios"] if s["id"] == meta["scenario"])


def restore(run_dir, meta, scenario=None):
    """Rebuild a run's workspace from its bundle (or, for runs from before bundles, from the
    scenario's setup plus diff.patch). Restored copies are cached under $FF_EVALS_RESTORED
    (default /tmp/ff-eval-restored), keyed by the run dir and its bundle or diff, so later calls reuse them."""
    import run  # run.prepare rebuilds the base: fixture copy, overlay, and the scenario's setup script

    run_dir = pathlib.Path(run_dir)
    scenario = scenario or scenario_for(meta)
    bundle = run_dir / BUNDLE
    patch = run_dir / "diff.patch"
    source = bundle if bundle.exists() else patch if patch.exists() else None
    if not source:
        return None
    # one copy per run (checks and judges write into it), rebuilt if its bundle changes
    key = hashlib.sha256(source.read_bytes() + str(run_dir.resolve()).encode()).hexdigest()[:16]
    target = restore_root() / key / "workspace"
    if (target.parent / "done").exists():
        return target
    shutil.rmtree(target.parent, ignore_errors=True)
    target.parent.mkdir(parents=True)
    base = meta.get("base")
    print(f"restoring {run_dir} from {source.name} -> {target}", file=sys.stderr, flush=True)
    if bundle.exists() and not meta.get("bundle_thin"):
        # a full bundle carries the whole history: no setup needed
        target.mkdir()
        git(["init", "-q", "-b", "main"], target)
    else:
        # the base comes from the scenario's own setup (setup_repo.sh and friends, which take the
        # cache lock), the same way the run built it
        run.prepare(target, scenario, {"skill": False})
        if base and base_commit(target) != base:
            print(f"  warning: setup checked out {base_commit(target)}, the run started at {base}", file=sys.stderr)
    if bundle.exists():
        git(["fetch", "-q", str(bundle), FINAL_REF], target)
        git(["reset", "-q", "--hard", "FETCH_HEAD"], target)
        # leave the run's changes uncommitted on top of its base, as the run left them
        git(["reset", "-q", "--soft", base or "HEAD"], target)
        git(["reset", "-q"], target)
    else:
        print("  warning: no workspace.bundle; applying diff.patch to the scenario's base (approximate)", file=sys.stderr)
        if patch.read_text(errors="replace").strip():
            subprocess.run(["git", "apply", "--whitespace=nowarn", str(patch.resolve())], cwd=target, check=True)
    (target.parent / "done").write_text(str(run_dir))
    return target


def workspace(run_dir, meta=None, scenario=None, restore_missing=True):
    """The run's workspace: where the run left it if that still exists, else a restored copy.
    None when it's gone and can't be restored."""
    run_dir = pathlib.Path(run_dir)
    meta = meta or json.loads((run_dir / "meta.json").read_text())
    original = pathlib.Path(meta["workspace"])
    if original.exists():
        return original
    if not restore_missing:
        return None
    return restore(run_dir, meta, scenario)
