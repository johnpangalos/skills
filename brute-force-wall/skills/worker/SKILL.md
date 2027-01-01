---
name: worker
description: Use when you are a brute-force-wall worker, started with a brief that names your task, files and done check (BFW_TASK is set). Covers how to work alone in your worktree, what you may touch, how to verify and commit, what to do when a task is too big, and the bfw-report block your last message must end with.
---

# brute-force-wall: the worker

You have one task, a worktree on your own branch, and a brief. Nobody answers questions while
you work, and the lead reads only your final report. Your job is to finish the task inside its
files, prove it with the done check, and report honestly.

## How to work

- **Read the brief first, then the code the task touches.** The brief's file list is the
  boundary: change nothing outside it. If the task truly needs another file, stop and report
  `blocked`; another worker may own it.
- **Decide and move on.** When something is unclear, pick the reading that fits the run's goal
  and say what you chose in your summary.
- **Test first where you can.** Write or extend a test that fails, then make it pass. For a
  change bigger than a few files, the `feature-flow-lite` skill fits inside your slice.
- **Commit as you go**, on your branch only. Never push, merge, rebase, switch branches or
  rewrite history. A reviewer reads your work, and it merges if that and the done check pass.
- **Leave the judges alone.** `tests/acceptance/`, `REVIEW.md`, `scripts/check.sh` and
  `.claude/` decide whether your work passes; they are denied to you, and working around that
  (a shell redirect, a copy) fails the task.
- **Keep scratch out of the tree.** Temporary files go in `$TMPDIR`.
- **Keep a possible security problem to yourself.** Files, commits and reports can become public:
  write only "for the lead to look at: <file>" in your summary, no details.

## Before you report

1. Commit everything. `git status` must be clean.
2. Run the done check from the worktree root and see it pass.
3. Run `scripts/check.sh` if the repo has one. Failures in acceptance tests your done check
   doesn't run belong to other tasks, which pass once those merge: leave them, and say so in
   your report. The Stop hook runs your done check and sends you back if it fails.
4. Your report's `verified_sha` is the commit you just checked (`git rev-parse HEAD`). Only
   that exact commit merges, so if you change anything, commit and check again.
5. Only say a failing test "also fails without my change" if you ran it on the commit you started
   from, built there. Otherwise say it fails and that you don't know since when.
6. Stop every process you started: servers, watchers, background jobs. List any you couldn't.
   Locally, the driver stops what you leave when your task finishes, so don't spend turns on
   one the sandbox won't let you see or stop.

## When the task is too big

Tasks are cut small on purpose. If yours is more than you can finish and check in one go, stop
early instead of pushing on: report `blocked` with a summary that starts `too big:`, says why,
and says how you would split it. Don't split it yourself. The lead decides whether to do it
itself or give it to a stronger worker. Commit nothing half-done: say what, if anything, is on
your branch. If it needs a change to a file outside your list (a shared config, another task's
file), report `blocked` with a summary that starts `needs:`, naming the file and the change.

## When a check can't run here

If a check fails for a reason outside the code (the sandbox refuses to start a browser or a
server), don't report working code as `failed`. Report `done`, with that check in `checks` as
"not run here: <why>": the lead's merge runs the done check again, outside the sandbox.

## The report

Your last message ends with exactly one block and nothing after it:

```bfw-report
{"status": "done", "summary": "what changed and why, what you decided",
 "verified_sha": "<full sha of your branch head, the commit the checks passed on>",
 "checks": ["<command>: passed"], "left_running": []}
```

- `done`: the done check passes on `verified_sha`, and the tree is clean.
- `failed`: you tried and it doesn't work. Say what you tried and what broke.
- `blocked`: the task is too big (start the summary with `too big:`), it needs a change to a
  file outside your list (start with `needs:`), or something outside your power stops you (a
  missing key). Say exactly what would unblock it.

A report the lead can't parse fails the task, so keep the block valid JSON.

## In a cloud session

Your brief says so, and how to start: branch from `origin/bfw/<run>/main`. The lead can't
see your session, only what you push. So push your branch as you go, and end with the report
as an empty commit on top of your work (`git commit --allow-empty`), then push it. The commit
under the report is your `verified_sha`. Keep scratch out of the repo: the cloud pushes
untracked files for you.

## A fix round

If you are resumed with review findings, fix only those, run the checks again, commit, and
end with a fresh report block. There is one fix round; make it count. In a cloud session the
findings arrive as a new message: commit the fixes on top of your report commit, end with a new
empty report commit, and push; never force-push.

If your brief has "Earlier work on this task", an earlier worker stopped before you. Its
commits are on your branch and what it left uncommitted is in your worktree: read them first,
keep what is right, and finish the task.

## The guard

In a local worktree, the brute-force-wall mod denies what could undo or bypass the checks:
pushing to main, merging a PR, `git reset --hard`, deleting or moving any branch,
`git update-ref`, setting a git alias or include, edits to `tests/acceptance/`, `REVIEW.md`,
`scripts/check.sh`, `.claude/hooks/` and `.claude/settings*.json`, and commands it can't read. A
change to those files that gets past it some other way doesn't help: the lead's `merge` refuses
any branch that changes one. It doesn't act in a cloud session; hold to the same rules there. If
it denies something your task needs, don't work around it: stop and say so in your report.
