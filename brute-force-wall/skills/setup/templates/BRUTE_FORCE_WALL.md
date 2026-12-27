# brute-force-wall: {{REPO}}

<!-- Written by brute-force-wall:setup. Holds what is true of this repo for every run. Edit it like a
CLAUDE.md; a run that learns something new adds a line. -->

## Kind

{{KIND}}

## Checks

- Every turn (`scripts/check.sh`, under 2 minutes): {{CHEAP}}
- Full, before a task's PR and on the integration branch: {{FULL}}
- Run it: the `verify` skill (`.claude/skills/verify/SKILL.md`).

## Working here

What a worker needs to know to work in this repo, one line each: the language, package manager
and frameworks; how to run one test; the settings and config that trip agents up; what a check
needs to run inside Claude Code's sandbox; and what earlier runs learned. The driver puts this
section into every worker's brief, so keep it short and true of every task.

{{WORKING_HERE}}

## Routing

- Needs this machine (secrets in `.env`, a simulator, a local database, a browser): {{LOCAL_ONLY}}
- Fine in the cloud (repo only, setup script `{{CLOUD_SETUP}}`): {{CLOUD_OK}}

## Rebuildable

Cleanup removes a finished worktree only if every git-ignored file in it is rebuildable or was
copied in by the run, and keeps it otherwise. `node_modules`, `dist`, `build`, `target`,
`.venv`, `.next`, `coverage` and other common caches are already counted. Add this repo's own
as list items that start with the name in backticks (- `generated/`: why); a name matches an
ignored folder or file of that name at any depth. Names elsewhere in this section don't count.

{{REBUILDABLE}}

## Copy into worktrees

A worktree holds only what git tracks. The driver copies these git-ignored files from this
checkout into every task's worktree when it starts (list items that start with the path in
backticks, relative to the repo root: - `.env`: the API keys). Cleanup deletes the copies with
the worktree. Anything listed that is tracked, missing, a folder or outside the repo is skipped,
and the driver says so.

{{COPY}}

## Protected

Claude's Edit and Write tools are denied on these (`.claude/settings.json`); people edit them:
`tests/acceptance/`, `REVIEW.md`, `scripts/check.sh`, `.claude/hooks/`, `.claude/settings.json`.

## Standing criteria

{{CRITERIA}}
