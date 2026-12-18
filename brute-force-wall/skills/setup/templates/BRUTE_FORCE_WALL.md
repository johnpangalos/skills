# brute-force-wall: {{REPO}}

<!-- Written by brute-force-wall:setup. Holds what is true of this repo for every run. Edit it like a
CLAUDE.md; a run that learns something new adds a line. -->

## Kind

{{KIND}}

## Checks

- Every turn (`scripts/check.sh`, under 2 minutes): {{CHEAP}}
- Full, before a task's PR and on the integration branch: {{FULL}}
- Run it: the `verify` skill (`.claude/skills/verify/SKILL.md`).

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

## Protected

Claude's Edit and Write tools are denied on these (`.claude/settings.json`); people edit them:
`tests/acceptance/`, `REVIEW.md`, `scripts/check.sh`, `.claude/hooks/`, `.claude/settings.json`.

## Standing criteria

{{CRITERIA}}
