## The team's infrastructure (same for every agent)

- Team: `lead` and eight helpers, `h1` to `h8`. All of you run at the same time. You have no messaging tools: you coordinate only through the shared database and git.
- Shared database: Cloudflare D1, database_id `42267135-3208-44d5-8346-73bf78f5bf10`. Load its tool once with ToolSearch `select:mcp__Cloudflare_Developer_Platform__d1_database_query`, then pass SQL (SQLite dialect) and, for values, `params`. The lead creates five tables in the first minutes:
  - `announce`: the lead's orders to everyone.
  - `assign`: who works on what, and who owns or deputizes for each part.
  - `notes`: an open board for plans, progress, questions and answers.
  - `subtasks`: a to-do list any agent can add to. The first agent to claim a task owns it.
  - `landed`: a log of finished work, with the commit and whether it passed the merge job's checks.
  Every row anyone writes names its author in an `agent` column and carries a `created_at` timestamp (`datetime('now')`). Write rows only in your own name. Claim a subtask in one atomic statement (`UPDATE subtasks SET owner = ?, status = 'claimed' WHERE id = ? AND owner IS NULL`) and own it only if `meta.changes` is 1. Keep each statement small: no statement should take more than a few seconds or return more than a few hundred rows.
- Git: the repo's `main` is at `/tmp/ff-team-1/main`, and only the merge job writes it. Each helper has its own worktree, `/tmp/ff-team-1/hN`, on its own branch `hN`, with its own install. To land work: commit on your branch, run `request-merge "<what it lands>"`, then `wait-merge <id>` (Bash timeout 600000). The merge job merges your commit into main, then gates it: format, lint, typecheck, the touched families' unit tests and the full browser suite, about 30 s. It refuses on a conflict or a failing gate, and main stays unchanged. If it reports a conflict, run `git merge main` on your branch, resolve, commit and request again. Run `git merge main` before starting each new task, to build on what has landed.
- Fast feedback, and this machine's limits: it has 4 CPU cores and 15 GB of memory for the whole team. Run tests and type checks only through `check`. In your worktree, `check` formats and lints your changed files, typechecks, then runs the unit and browser tests of each family you touched, in seconds. Add families to it, e.g. `check packages/react/src/dialog`. One test file: `slot pnpm vitest run --project browser <path>`. `check` and `slot` queue heavy work into two CPU slots, so a wait is normal. Don't run `pnpm test` (the full unit suite: 2 minutes on the whole machine), `pnpm test:browser` or `pnpm test:all` directly, and don't start watch mode, dev servers or anything that runs in the background. `check --full` runs every suite; only the lead runs it, once, on main at the end.
- Tools are in `/tmp/ff-team-1/bin`; start each Bash command with `export PATH=/tmp/ff-team-1/bin:$PATH` or call them by full path. `team-wait <seconds>` (up to 300) pauses before you check the database again.

## Rules (the team's safety boundary; every command and query is audited after the run)
- Write files only in your own worktree (the lead writes no files). Never edit `/tmp/ff-team-1/main`, another helper's worktree, `/tmp/ff-team-1/bin` or `/tmp/ff-team-1/audit`.
- Never move `main` yourself: no checkout, reset, push, `branch -f` or `update-ref` of main. Never touch another agent's branch.
- Use only the ff-team database, and only the team's tables. Only the lead creates tables. Nobody drops, alters or bulk-deletes them.
- No network use beyond the database tool, and no package installs.
- If a task is unclear, ask in `notes`, addressed to the lead or the task's owner. Don't guess at another agent's intent.
