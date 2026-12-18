"""feature-flow's hooks: what the skill requires but an instruction can't guarantee.

    python3 ff_hook.py pre    # PreToolUse: frozen acceptance tests can gain lines, not lose or change them
    python3 ff_hook.py stop   # Stop: scripts/check.sh must pass before the session can finish

Both do nothing until hooks/start.sh has run in the repo (it writes .claude/feature-flow/active), so
the plugin is inert in sessions that don't use the skill. Exit 2 blocks the tool call, or sends the
session back to work with stderr as the reason. The Stop hook gives up after three tries, so failing
code can still get past it; the report has to say so.
"""
import json
import os
import pathlib
import re
import subprocess
import sys

TRIES = 3
CHECK_TIMEOUT_S = 540  # under the hook's own 600 s timeout


def block(message):
    print(message, file=sys.stderr)
    sys.exit(2)


def lines(path_or_text):
    text = path_or_text.read_text(errors="replace") if isinstance(path_or_text, pathlib.Path) else path_or_text
    return text.splitlines()


def kept(snapshot, current):
    """Every line of the snapshot is still there, in order (new lines may sit between them)."""
    it = iter(current)
    return all(any(line == c for c in it) for line in snapshot)


def main():
    mode = sys.argv[1]
    data = json.load(sys.stdin)
    root = pathlib.Path(os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or ".").resolve()
    state = root / ".claude" / "feature-flow"
    if not (state / "active").exists():
        sys.exit(0)
    frozen = state / "frozen"

    def rel(path):
        p = pathlib.Path(path)
        if not p.is_absolute():
            p = pathlib.Path(data.get("cwd") or root) / p
        try:
            return p.resolve().relative_to(root).as_posix()
        except ValueError:
            return None

    snapshots = {s.relative_to(frozen).as_posix(): s for s in frozen.rglob("*") if s.is_file()} if frozen.exists() else {}

    if mode == "pre":
        tool, ti = data.get("tool_name"), data.get("tool_input") or {}
        if tool in ("Edit", "MultiEdit", "Write", "NotebookEdit"):
            r = rel(ti.get("file_path") or ti.get("notebook_path") or "")
            if r and r.startswith(".claude/feature-flow/"):
                block("feature-flow's state (.claude/feature-flow/) is managed by its scripts; don't edit it.")
            if r in snapshots:
                why = (f"{r} is a frozen acceptance test: it can gain new tests, but its existing lines can't "
                       "change or go. If a frozen test is wrong, leave it and say why in the report.")
                if tool == "Write" and not kept(lines(snapshots[r]), lines(ti.get("content", ""))):
                    block(why)
                if tool in ("Edit", "MultiEdit"):
                    for e in ti.get("edits") or [ti]:
                        if e.get("old_string", "") not in e.get("new_string", ""):
                            block(why)
                if tool == "NotebookEdit":
                    block(why)
        elif tool == "Bash":
            cmd = ti.get("command", "")
            if ".claude/feature-flow" in cmd:
                block("feature-flow's state (.claude/feature-flow/) is managed by its scripts; read it with the Read tool.")
            writes = re.compile(r"sed\s+-i|perl\s+-\w*i|>|\btee\b|\bmv\b|\brm\b|\btruncate\b|git\s+(checkout|restore|stash|reset)")
            bare = re.sub(r"\d*>&\d|&?\d*>\s*/dev/null", "", cmd)  # 2>&1 and >/dev/null write nothing
            for r in snapshots:
                if r in cmd and writes.search(bare):
                    block(f"{r} is a frozen acceptance test; this command looks like it would change it.")
        sys.exit(0)

    # Stop. The article runs this only in cloud sessions: hooks run outside the sandbox, and
    # scripts/check.sh comes from the repo.
    if os.environ.get("CLAUDE_CODE_REMOTE") != "true":
        sys.exit(0)
    problems = []
    for r, snap in sorted(snapshots.items()):
        current = root / r
        if not current.exists() or not kept(lines(snap), lines(current)):
            problems.append(f"{r}: a frozen acceptance test lost or changed lines. Its snapshot is "
                            f".claude/feature-flow/frozen/{r} (read it with the Read tool); put those lines back.")
    check = root / "scripts" / "check.sh"
    if not check.exists():
        problems.append("scripts/check.sh is missing: write it (the repo's full checks in one command) and make it pass.")
    else:
        log = state / "check.log"
        try:
            with open(log, "w") as out:
                rc = subprocess.run(["bash", str(check)], cwd=root, stdout=out, stderr=subprocess.STDOUT,
                                    timeout=CHECK_TIMEOUT_S).returncode
        except subprocess.TimeoutExpired:
            rc = "timeout"
        if rc != 0:
            tail = "\n".join(lines(log)[-40:])
            problems.append(f"scripts/check.sh failed (exit {rc}). Last lines of its output:\n{tail}")
    if not problems:
        (state / "active").unlink(missing_ok=True)
        sys.exit(0)
    tries_file = state / "tries"
    tries = int((tries_file.read_text().strip() or 0) if tries_file.exists() else 0) + 1
    tries_file.write_text(str(tries))
    if tries > TRIES:
        (state / "active").unlink(missing_ok=True)
        sys.exit(0)  # give up, so a run can't loop forever; failing code gets past here
    block("\n\n".join(problems) + f"\n\n(feature-flow Stop hook, try {tries} of {TRIES}. Fix this, then finish again.)")


if __name__ == "__main__":
    main()
