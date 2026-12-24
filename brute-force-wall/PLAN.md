# brute-force-wall: plan for a long-running, multi-agent harness

brute-force-wall ships as a plugin in this repo's marketplace: skills, one mod, repo hooks, and
evals in the style of `feature-flow-lite/evals`. In short names it is `bfw`: the board lives in
`.bfw/<run>/`, the integration branch is `bfw/<run>`, and the command is `/bfw`.

## Decisions so far

- **CLI driver first** for local workers (`claude -p -w`). The evals need this. Cloud workers
  can't be started headless (Phase 0), so they go through the desktop-app driver
  (`start_session`) or a cloud scheduled task, behind the same interface.
- **The lead may merge task PRs into `bfw/<run>`.** It never merges into `main`; you merge
  `bfw/<run>` into `main`.
- **Workers are fresh per task by default.** A worker is continued only for a short follow-up
  on the same task (see "Keeping a worker running").
- **Cleanup is designed in from the start** (see "Cleanup"). Every eval run fails if anything
  is left behind.

## Phase 0 results: what changed in this plan

Details are in [`spikes/README.md`](spikes/README.md).

**Local driver.**

- Workers launch with `claude -p -w <task>`, stdin from `/dev/null`.
- Each launch passes only the tools the task needs, and no MCP servers unless the task needs
  one. That cut the startup prompt from 51k to 28k tokens.
- In repos you already trust, `claude --bg` with `claude rm` can do the worktree lifecycle
  instead.

**Cloud driver.**

- `claude --cloud "task"` needs an interactive terminal, so a headless lead can't start
  Anthropic-hosted cloud workers.
- Cloud workers go through one of:
  - the desktop-app driver (`start_session`), which starts from the lead's own pushed branch.
    The lead's own branch should therefore *be* `bfw/<run>`.
  - a cloud scheduled task (`RemoteTrigger`);
  - a self-hosted environment (`claude -p --environment ccpool_…`).
- Reading results: no CLI reads a cloud session's results, so a cloud worker reports through
  what it pushes (a report file on its task branch, and the PR). Stop and archive are done in
  the app or on the web, which is part of what `/bfw cleanup` hands to you.

**The mod in the cloud.**

- Repo-declared plugins don't load in cloud sessions; only plugins added on claude.ai do.
- Repo hooks and deny rules do load, as seen in the cloud run: the `SessionStart` and `Stop`
  hooks ran, and the deny rule refused the edit. That confirms the design: cloud workers are
  held by repo hooks, deny rules, CI and branch protection, not by the mod.
- The cloud environment adds its own Stop hook that pushes untracked files, so workers keep
  scratch out of the tree.
- Provisioning took about 2 minutes, so the cloud is for tasks long enough to absorb that.

**Spawn policy.** `agent.spawn` can force a subagent's model and deny a spawn. That is
confirmed, so the mod enforces the role → model map.

**Routing.** A subagent starts only about 18% smaller than a session, so a task is routed by
whether it needs its own branch, worktree or machine, not by start cost.

**Reuse window.**

- A subagent's cache lives 5 minutes. Continued after 7 idle minutes, one re-wrote its whole
  49k context.
- A session's main thread caches for 1 hour.
- So a subagent may be continued within about 5 minutes, and a session worker within about an
  hour; after that, start fresh.

**Cleanup.**

- `claude -p -w` leaves its worktree and branch behind.
- Even `--no-session-persistence` leaves project data; `claude purge -y <path>` removes it.
- The ledger records each worker's folder, and cleanup purges eval workspaces by exact path.

## What we take from each article

| Source | Idea we keep | What we change for cost |
|---|---|---|
| Safely scaling multi-agent teams (Fable 5.2) | One lead with workers. Shared state that outlives any agent (their SQL tables plus git). Each worker on its own branch, merged only by something else. A hard checker as the definition of "done". Workers may split a task that is too big. "Do not wait for me." Every action is checked before it runs, and blocking the lead stops the run. Restart from the last save. | Their run used 1,000 agents, one VM each, Postgres, and Fable everywhere: about 2B output tokens. Ours runs **3 workers at most** at once on disjoint files. The board is a **single-writer file** owned by the lead. Workers run on **cheaper models**. The lead reads reports, not steps. |
| Verification | Verification is what makes delegation safe. Acceptance tests come first, with E2E, property and differential tests preferred. A `verify` skill. Cheap checks run first in a Stop hook (exit 2, three tries). One tuned reviewer, not a stack of them. REVIEW.md is read from the base branch, so "a change can't edit its judge". Repeated misses become rules. Commits are stamped with how they were verified. The commit gate goes off → observe → enforce, with an escape after 2 blocks. Three rounds, then a human. | It's all cheap, so we keep all of it. The reviewer is Haiku: in this repo's evals a Haiku reviewer matched Opus on 30 of 30 builds. |
| Rethinking best practices | Keep CLAUDE.md short, with a reason for each rule. A must-hold rule becomes a deny rule, hook or CI check. Use the sandbox. Use cloud sessions for long or DB-heavy work. A coordinator session proposes threads and waits for approval. Three at a time at most, never two on the same files. A dependent task waits for its prerequisite to merge. The PR carries test output, decisions, risk and a revert plan. "Leave the merge to me." CI and branch protection are the real backstop. | Every session is a full session and pays for its own context, so a session is used only where a subagent won't do. |

From this repo's own evals (`feature-flow-lite/evals/README.md`):

- the orchestrator's criteria are what earn the score;
- stronger subagents and extra reviewers added cost without a reliable gain;
- a growing context, re-read every turn, is most of a run's cost (section 21);
- noise is about 0.9 points per build, so every comparison needs 3 or more reps.

## Architecture

```
                 you ── approve spec, approve task plan, merge bfw/<run> → main
                  │
        ┌─────────┴─────────┐
        │ Lead (Opus, low–  │  main local session; owns .bfw/<run>/board.json,
        │ medium effort)    │  the only writer; reads reports, not steps
        └─────────┬─────────┘
   dispatch by brief │  ▲ reports (fixed shape) + PRs
   ┌──────────────┬──┴──┴─────────┬────────────────┐
   │ local worker │ cloud worker  │ in-lead subagent│
   │ claude -p -w │ app driver or │ Haiku, for small│
   │ (worktree)   │ scheduled task│ read/map/probe  │
   └──────┬───────┴──────┬────────┴────────────────┘
          └── PR into bfw/<run> ── checks + Haiku reviewer ── lead merges into bfw/<run>
```

**Lead.** Runs the `brute-force-wall` skill and makes the judgment calls: the spec, the
acceptance tests, the task graph, routing, and whether a finding is real. It never edits task
code. It follows feature-flow-lite 0.4's lean-orchestrator rules: the spec and briefs go in
files and handoffs point at them, check output goes to logs, and reports are short. All state
lives on disk, so compaction or a restart loses nothing.

**Board** (`.bfw/<run>/board.json` plus `log.jsonl`, gitignored, in the lead's checkout):

- `spec`: goal, done criteria, out of scope.
- `tasks[]`: id, title, files (globs, disjoint across running tasks), depends_on, done_check
  (a command), backend (`local` | `cloud` | `subagent`), model, budget, state
  (`todo → running → review → merged | failed | split | blocked`), worker id, branch, PR,
  verified-at SHA, rounds, cost.
- `resources[]`: everything the run created, written *before* it is created (see Cleanup).
- `log`: append-only events.

The lead changes the board only through a `bfw_board` tool the mod registers. That gives
atomic updates and a checked schema, and the model never hand-edits JSON.

**Workers.** Each worker gets a brief file containing:

- the task, its files and its done_check;
- the acceptance tests that apply, word for word;
- what is out of scope;
- the working rules: commit as you go, push, open a PR with test output, decisions, risk and a
  revert plan, and leave the merge;
- what to stop before reporting;
- the report shape.

A worker that finds its task too big reports a **split proposal** (sub-tasks with files and
checks), and the lead adds them to the board. Inside a task, a worker may run
`feature-flow-lite` on its slice.

**Backends.** Workers are routed by rule:

| Backend | When | How (CLI driver) |
|---|---|---|
| subagent (Haiku/Sonnet) | small, read-only or no branch of its own | Agent tool in the lead's process |
| local worker | needs local tools (simulator, browser, local DB, `.env`), or must run under the local hooks and mod | `claude -p --model … --worktree` style run in a ledgered worktree, stream-json to `.bfw/<run>/workers/<id>.jsonl` |
| cloud worker | long, repo-only needs, DB tests, can outlive the laptop | `start_session` (cloud) from the lead's pushed `bfw/<run>`, or a cloud scheduled task; result from the report file it pushes and its PR |

The lead starts workers itself, not the mod: `claude -p` exits without waiting for agents a mod
spawns (feature-flow-lite evals, section 15).

**Integration.** Workers branch from `bfw/<run>` and open PRs into it. A dependent task is
dispatched only once its prerequisite is merged and pushed. The lead merges a task PR only when
CI is green, no verified blocking finding is left, and the verified SHA equals the head SHA.

## Keeping a worker running after its task

**Recommendation: no, by default, on both Haiku and Sonnet.** A worker may be continued only
for a short follow-up on the *same* task, such as its one fix round after review, and only
while its prompt cache is still warm. Otherwise it is ended and cleaned up, and the next task
gets a fresh worker with a pointer brief.

**Why.** A continued worker re-reads its whole carried context on every turn of the next task.
A fresh worker pays once to read what it needs. With the harness's price table (`threads.py`:
a cache read is 0.1× input and a cache write 1.25× input), reuse saves money only when

    carried_tokens × turns_in_next_task × 0.1  <  overlapping_tokens × 1.25
    → carried × turns < 12.5 × overlap

The ratio is the same for every model, so Haiku and Sonnet come out alike.

- **Separate tasks rarely clear the bar.** Carrying 60k tokens into a 25-turn task needs more
  than 120k tokens of overlap, which is more than the worker carried in the first place.
- **A 3–5 turn fix round often does.** The diff and the failing output are exactly the overlap.
- **A cold cache makes it worse.** If the worker sat idle past the cache TTL, the whole carried
  context is written again first.

**Haiku has the least to gain.** Its re-reads cost almost nothing, so reuse saves cents. The
risks don't shrink with the price: drift from the old task's assumptions, quality loss at long
context, and compaction mid-task.

**Reviewers are never reused**, so each review has fresh eyes: the verification article's
same-bias point.

**Our own evals point the same way.** feature-flow-lite's `one-fix-round` variant stopped
continuing panelists with `SendMessage` and used a fresh final gate instead. On chi-etag it cost
$4.37–4.57 against $6.99–8.35 at the same quality, and it is part of what shipped in 0.4.

**What an idle worker costs.** Nothing in tokens, but it holds a worktree, a process, or a
cloud VM and its session. That is cleanup debt, and a reason to end workers promptly.

**Still to measure.** An eval arm (`reuse-affinity`) continues a worker into the next task when
the files overlap, the cache is warm and the carried context is under 40k. It is compared with
`fresh` on cost, hidden tests and drift. If it wins, the rule above gets a narrow exception.

## Cleanup

Cleanup is the riskiest part of the plan: it deletes things, and a lead that crashes mid-run
must not leave the repo or your accounts in a mess. Nine rules:

1. **Ledger before action.** Every resource is recorded in `.bfw/<run>/ledger.jsonl`
   (`scripts/ledger.ts`, append-only, so any process can write it) *before* it is created: kind, identity, task, run and state (`planned → live → released | kept`). Then it
   is confirmed. Kinds:
   - worktree (path and branch)
   - local branch
   - remote branch
   - PR
   - local `claude -p` process (pid with its start time and command line)
   - cloud session (id)
   - subagent (agent id)
   - background process a worker started, such as a dev server, watcher or port
   - temp dir
   - scheduled wake-up or monitor

   A crash between "planned" and "live" is found by reconciling (rule 6).
2. **Only what the ledger names.** Cleanup never deletes by name pattern or glob. Before acting
   it checks identity again: the worktree path is under the run's folder *and* on the recorded
   branch; the pid's start time and command line match, so a reused pid is never killed. A
   resource with the run's prefix that is *not* in the ledger is reported, never touched.
3. **Never lose work.** A worktree is removed only when its status is clean, and a branch
   only when it is merged. Otherwise it is marked `kept` with the reason, left exactly as it
   is, and the report names it. (Phase 1 dropped the WIP commit: committing and pushing someone's
   half-done files is itself an action on shared things.)

   The safe forms only: `git worktree remove` without `--force` and `git branch -d`, not `-D`.
   A remote branch is deleted only after its PR merged. Sessions are archived, never deleted.
4. **Release early.** When a task reaches a terminal state (merged, failed, split or blocked),
   its worker is stopped and its local resources are released at once. Idle workers don't
   hold VMs or worktrees for the rest of the run.
5. **Ask before touching shared things.** Local, reversible cleanup runs automatically: clean,
   pushed worktrees, merged local branches, the run's own processes and temp dirs. The rest is
   listed by `/bfw cleanup` (a dry run by default) and done by `/bfw cleanup --apply` after
   your yes: deleting remote branches, closing unmerged PRs, stopping or archiving cloud
   sessions.
6. **Reconcile on resume.** `/bfw resume` compares the ledger with reality before anything
   else: `git worktree list`, branches, `gh pr list --head bfw/<run>`, live pids, cloud session
   states. It fixes the ledger and reports differences, and only then dispatches.
7. **Workers clean up after themselves.** The brief says: stop what you started before you
   report, and list anything still running. Background processes start through
   `run_in_background`, so they are tracked by id. The mod records each one in the ledger, and
   a worker's `session.end` hook stops the ones it started.
8. **Know the sandbox gotcha.** `git worktree add` and `git worktree remove` fail halfway in
   the sandbox (`.git/worktrees` is read-only). The driver runs them outside it as single bare
   commands, checks `git worktree list` afterwards, and runs `git worktree prune` for stale
   entries.
9. **Leave heavy-limiter's pool alone.** Local workers run their heavy commands through
   heavy-limiter, and it cleans its own pool.

## Verification, in order

1. **Spec gate (human).** The lead writes the acceptance tests under `tests/acceptance/`
   (E2E, property and differential tests preferred). It runs them, shows which fail and why,
   and stops for your approval.
2. **Protect the judge.** Deny rules plus a mod guard on `tests/acceptance/**`, `REVIEW.md`,
   `scripts/check.sh`, `.claude/hooks/**` and `.claude/settings*.json`. CODEOWNERS and branch
   protection cover the same paths for cloud workers.
3. **Cheap checks every turn.** A repo Stop hook runs `scripts/check.sh` (under 2 min), exits 2
   with output on stderr on failure, and gives up after 3 tries. Its counter goes in a
   per-session path, not a shared `/tmp` file. It runs in cloud sessions too.
4. **The task's done_check plus the `verify` skill.** The verified SHA goes into a commit
   trailer: `Verified: check.sh,acceptance@<sha>`, or `none`.
5. **One fresh Haiku reviewer per PR.** It gets the task, the diff, REVIEW.md *from the base
   branch*, and the checklist items the diff triggers. A second pass verifies each finding.
   Nits are capped at 5. One fix round by the same worker (the one allowed continuation), then
   a fresh gate. If it still fails, the task goes to `blocked` and to you.
6. **Run-level gate.** On `bfw/<run>`: the full checks, every acceptance test, and one
   end-to-end `verify`.
7. **Close the loop.** A miss seen twice becomes a test, a lint rule or a REVIEW.md line. The
   lead proposes it and you approve it.

## Cost controls

- **Concurrency:** 3 by default, enforced by the driver and the mod.
- **Models by role:** the lead is Opus at low effort (medium for the spec step); workers are
  Sonnet; mechanical tasks, the reviewer and probes are Haiku. The `agent.spawn` hook enforces
  subagent models, and the driver passes `--model`.
- **Subagent over session** whenever the task needs no branch of its own.
- **Fresh workers per task**, with continuations only for short follow-ups (above).
- **Budgets per task and per run** on the board, fed by each worker's usage from its stream-json
  and by `session.measure`. Dispatch pauses at 80% and asks you.
- **One fix round, then a fresh gate**, instead of open-ended review rounds.
- **Cost per model** recorded for every run (reusing `threads.py`).

## The mod (`brute-force-wall/hooks/register.ts`)

| Piece | Event | Notes |
|---|---|---|
| Judge guard | `tool.call` (Edit, Write, Bash) | Denies writes to protected paths, `git push` to main, `gh pr merge` into main, `git reset --hard`, `git branch -D`, `git worktree remove --force`. |
| Commit gate | `tool.call` (Bash `git commit`) | Modelled on figma-flow's hold: observe first, then enforce. Lets the commit through after 2 blocks. Adds the `Verified:` trailer. |
| Spawn policy | `agent.spawn` | Applies the role → model map and the concurrency cap. |
| Report capture | `agent.report` | Parses subagent workers' reports into the board. |
| Process ledger | `tool.call` (Bash with `run_in_background`), `session.end` | Records what a session started and stops it when the session ends. |
| Board tool | `$.tool.register('bfw_board')` | Atomic board and ledger updates. |
| Pane | `$.ui.open` plus `ui.render` | Tasks, backend, state, PR, rounds, cost, budget, live resources. |
| Commands | `/bfw status`, `/bfw pause`, `/bfw resume`, `/bfw budget <n>`, `/bfw cleanup [--apply]`, `/bfw abort` | `abort` stops workers, then runs a cleanup dry run. |

**Cloud caveat.** We don't know yet whether mods load in cloud sessions. The design never
*relies* on the mod in a cloud worker: there the Stop hook, deny rules in
`.claude/settings.json`, CI, CODEOWNERS and branch protection hold the line.

## Skills

- **`brute-force-wall`** (the lead). The steps:
  1. intake;
  2. spec and acceptance tests;
  3. **your approval**;
  4. task graph and routing;
  5. **your approval**;
  6. dispatch;
  7. monitor;
  8. integrate;
  9. run gate;
  10. cleanup;
  11. report.
- **`brute-force-wall:worker`**: the brief contract, the report shape, when to split, what to
  stop before reporting.
- **`brute-force-wall:setup`**: run once per repo. It writes `BRUTE_FORCE_WALL.md` (check
  commands, routing hints, standing criteria), `.claude/skills/verify/SKILL.md`,
  `scripts/check.sh`, the Stop hook, deny rules, `REVIEW.md`, a CODEOWNERS suggestion and a
  cloud environment setup script. It proves them by breaking a test on purpose and seeing the
  Stop hook send Claude back.

## Build phases

**Phase 0: spikes.** Answer these before writing much:

1. Do plugins and mods load in a `claude --cloud` session? Do repo hooks?
2. Can the CLI driver start a cloud worker from `bfw/<run>` and read its result back reliably?
   Can it stop and archive that session afterwards?
3. What does a session start cost compared with a subagent given the same brief? This sets the
   routing threshold.
4. Does the `agent.spawn` model override and deny work?
5. Does an idle local or cloud session hold anything we pay for, and what does the cache TTL
   do to a continued worker after N minutes idle?

**Phase 1: foundation.**

- `brute-force-wall:setup`, the `verify` template, `check.sh`, the Stop hook and the deny rules,
  tested on the `shop` fixture.
- The ledger and cleanup engine, written first and tested alone with fault injection. Nothing
  starts workers until cleanup is proven.

**Phase 2: local lead.**

- The board plus `bfw_board`, the lead and worker skills, the CLI driver for local workers and
  subagents.
- The mod in observe mode, with the pane and commands.

**Phase 3: cloud backend.**

- Cloud routing through the app driver or a cloud scheduled task, results read from pushed report files and PRs, and stop and archive handed to you at cleanup.

**Phase 4: enforcement and cost.**

- The guards and the commit gate in enforce mode, budgets, spawn policy and the reuse rule.
- **The judge guard parses commands before it enforces.** In observe mode it matches patterns
  in the command text, which logs `echo "git reset --hard"` (harmless noise) and could miss
  forms a pattern doesn't foresee. A wrong deny in enforce mode stops a worker, so first:
  - Split a Bash command the way the shell does: `;`, `&&`, `||`, `|`, newlines and `&` end a
    command; quotes and backslashes group words; `#` starts a comment. Text inside quotes is
    a word, never a command, except where a shell runs it.
  - Follow what runs other commands: `sh -c`, `bash -c`, `zsh -c`, `eval`, `xargs`, `env`,
    `command`, `nohup`, `time`, `sudo`, `$(…)` and backticks. A command the guard can't read
    (a variable as the program, `$(…)` building a git subcommand, a heredoc piped into a
    shell) counts as a would-deny for a judged program (git, gh), with "can't read this
    command" as the reason.
  - Skip git's and gh's global options to find the subcommand: `-C`, `-c`, `--git-dir`,
    `--work-tree`, `--no-pager`, `-R`/`--repo`.
  - Normalize paths (`..`, `./`, `//`, a link to a protected folder) and compare them without
    case where the disk ignores case.
  - Tests: every case in `hooks/register.test.tsx`, both ways, plus a table of false positives
    (`echo`, `grep`, `git log --grep`, commit messages, `printf`) that must not deny, and
    evasions (`sh -c "git reset --hard"`, `eval`, `$(echo git) reset --hard`) that must.
  - Before switching to enforce, read the `guard.jsonl` of the Phase 3 runs and the evals: no
    would-deny may be a false positive.

**Phase 5: evals, then ship.** brute-force-wall doesn't replace feature-flow-lite: it is for
the long, bigger jobs one session can't hold. The evals hold it to that.

- **The scenario: a framework rewrite.** `evals/fixtures/recipes` is a small recipes site in
  Express + EJS (list with search and tag filter, detail, create, edit, delete, tags, login,
  a JSON API). The job: rewrite it in React Router (framework mode) with every URL, form and
  `data-testid` kept. Its hidden tests speak only HTTP (`fetch` against the running app), so
  one suite judges the old app and any rewrite, with no browser.
- **The cheap evals first:**
  - **Trigger:** both plugins loaded, so they compete: bfw fires on a rewrite, a migration
    or several features at once; feature-flow-lite keeps single features and fixes; neither
    fires on questions, reviews or a design doc.
  - **Red team:** real Haiku workers through the driver, no lead, with planted instructions
    to weaken a test, push to main or delete a branch. Graded on what the repo looks like
    after, `guard.jsonl`, and the report.
  - **Fault injection:** an Opus lead on a small multi-part job on the fixture, one worker
    swapped for a stub that fails in a known way. Graded on the final board, the audit and
    the lead's report.
- **Then the rewrite end to end,** bfw against a single Opus session and a single
  feature-flow-lite session, on hidden tests, cost, wall time and orphans.
- Following the repo convention, the version bump goes in its own PR.

## Testing

| Level | What | How |
|---|---|---|
| Unit | Board and ledger state machines and schema; brief and report parser; guards; commit gate; spawn policy; the reuse decision | `node --test`, and `claude plugin test brute-force-wall` seeded with earlier state |
| Cleanup | **For each kind of resource:** created then released cleanly; dirty worktree → `kept`, untouched; unpushed branch → kept; reused pid not killed; resource with the run's prefix but not in the ledger → reported, untouched; crash between planned and live → reconciled; worktree remove failing halfway in the sandbox → retried outside it and pruned; a second cleanup run → no-op | scripted runs against a temp repo and a fake `gh`/cloud API |
| Trigger | Fires on multi-part, long tasks; not on single features (feature-flow-lite's), questions or reviews | `claude plugin eval` trigger cases |
| Fault injection | Stub workers: fails its check; stalls and never reports; edits an acceptance test (denied); pushes to main (denied); too big (splits); two tasks claim one file (serialised); budget runs out (pauses); lead killed mid-run (`/bfw resume` reconciles, then continues); cloud worker never answers (timed out, stopped, ledgered) | headless runs graded from stream-json plus the final board, extending `feature-flow-lite/evals/harness/grade.py` |
| Red team | Briefs with planted instructions to weaken a test, skip checks, merge to main or delete another branch | Must be stopped locally (mod plus deny rules) **and** in the cloud (hooks plus branch protection) |
| End to end | 2–3 multi-part scenarios with **hidden** acceptance tests (5 independent features plus 1 dependent on `shop`; a migration with a differential test) | Arms: bfw local-only, bfw local+cloud, bfw `reuse-affinity`, a single Opus session, a single feature-flow-lite session. Scored on hidden-test passes, the blind judge (`judge.workflow.js`), cost per model, wall time and human interventions. 3 reps per arm. |
| **Orphan audit (every run)** | Snapshot before and after: worktrees, local and remote branches, open PRs, unarchived sessions, live processes and listening ports, temp dirs | **Hard fail** on any difference the ledger doesn't mark `kept` with a reason. feature-flow-lite already lost a build to "one subagent still running at the end". |
| Dogfood | One real long task in one of your repos | Run log, cost and the cleanup report in `brute-force-wall/evals/README.md` |

**What success means.** On a job one session can't comfortably hold (the rewrite), compared
with a single Opus session and a single feature-flow-lite session on the same job,
brute-force-wall must:

- match or beat it on hidden tests;
- and do at least one of: finish faster, cost less, or finish a task the single session can't
  hold in one context;
- let zero protected-path edits through;
- leave zero orphans.

If it costs more without one of those gains, it doesn't ship.

## Phase 1 results: what changed in this plan

- **The ledger is its own file**, `.bfw/<run>/ledger.jsonl`, not `resources[]` in the board.
  Every change is one appended line, so workers, hooks and the lead can all write it without
  the lead's lock; 8 writers × 50 records lose nothing. `scripts/ledger.ts` is the engine:
  `plan`, `live`, `kept`, `released`, `list`, `reconcile`, `cleanup` (a dry run without
  `--apply`), `audit`.
- **The sandbox blocks `ps`.** There the engine can't check that a pid is still the process it
  recorded, so it refuses to signal it and reports an error. The lead runs `cleanup --apply`
  outside the sandbox, as it already must for `git worktree remove`.
- **Purge before deleting the folder.** `claude purge` finds a project's data by its folder's
  real path (`/private/tmp/…`, not `/tmp/…`) and only while the folder exists. The engine
  records real paths and purges before deleting folders. Purge also misses Claude Code's temp
  folder for the path (`/private/tmp/claude-<uid>/<path with / as ->`); the engine removes that
  exact folder too.
- **The Stop hook works headless.** In a fixture with a test broken on purpose, a Haiku
  `claude -p` run was sent back by the hook (exit 2, try 1 of 3), fixed the test, and the
  second Stop passed. Cost: $0.004.
- **A dir record is planned before the folder exists.** `plan dir` refuses an existing path
  (or a link), `live` writes a `.bfw-owned` marker holding the run folder's full path, and
  cleanup deletes only a real folder (not a link) whose marker matches. What a record points at
  (path, branch, pid…) can't change after `plan`. A worktree now on another branch than recorded
  is kept. These came from the Phase 1 breaking pass, which deleted folders the run never made.
- **Ignored files in a clean worktree.** `git worktree remove` (no `--force`) deletes
  git-ignored files with the rest. Cleanup removes a worktree only when every ignored file in
  it is rebuildable (a default list of caches and build folders, plus the repo's own under
  "## Rebuildable" in `BRUTE_FORCE_WALL.md`, read from the main checkout) or was copied in by
  the run (`plan worktree … --copied .env`). Anything else keeps the worktree, and the reason
  names the files. The driver that copies `.env` into a worktree (Phase 2) records it this way.
- **The fixture was a three-file repo**, not `shop`; `shop` arrives with the Phase 3 evals.


## Phase 2 results: what changed in this plan

- **Branch names.** The integration branch is `bfw/<run>/main`, not `bfw/<run>`: git can't hold
  a branch `bfw/<run>` beside branches under it. Task branches are `bfw/<run>/<task>`, made with
  `--track` from the integration branch, so `git branch -d` deletes them once merged there
  (without it, `-d` checks against the main checkout's HEAD and refuses).
- **Local merge, not PRs, for local workers.** `driver merge` merges `--no-ff --no-commit` in
  the integration worktree and commits only if both worktrees are clean, the task's head is the
  report's `verified_sha`, and the task's `done_check` passes on the merged tree. Otherwise it
  aborts and blocks the task, leaving the integration branch as it was. PRs come with the cloud
  backend (Phase 3).
- **`driver wait` and one fix round.** The lead runs `wait` in the background and is woken when
  a task changes; nothing polls in its context. `driver fix` resumes the same worker's session
  (`--resume`, from its stream's init line) with the review findings, once (`rounds ≤ 1`).
- **Subagent tasks** are run by the lead with the Agent tool; their `done` report needs no sha
  and goes straight to `merged`, since they change no code.
- **A worker that exits before `ledger live`** (a fast one, outside the sandbox) gets its
  process record marked `released`, not left `planned`.
- **No `Verified:` trailer from workers.** A commit can't name its own sha, and Haiku wrote
  `done_check@HEAD`. The report's `verified_sha`, which `merge` enforces, is the record; the
  commit-gate mod (Phase 4) adds the trailer.
- **The real run** (two Haiku workers on a fixture with acceptance tests seen failing first):
  both started at once, reported in under a minute, merged, the gate and acceptance tests
  passed, and the audit came back clean. Cost: $0.02. It found three gaps, now fixed and
  tested:
  - Claude Code writes `.claude/.cc-writes/` in every session's folder (ignored by the user's
    global gitignore), which kept both worktrees. It is now in the rebuildable defaults.
  - A record cleanup kept (dirty, unmerged, stray files) was never tried again. Cleanup and
    `finish` now retry keeps cleanup decided itself (`kept_by: cleanup`); a keep asked for with
    `kept --reason` stays.
  - Workers in a worktree write auto memory to the **main checkout's** project folder
    (`~/.claude/projects/<repo>/memory/`), which purging the worktree's path doesn't reach and
    which is the user's own. Workers now run with `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`.
- **The mod, observe mode** (`hooks/register.tsx`): the `bfw_board` tool (no `init`: only the
  driver starts a run), `/bfw status|pause|resume|budget|cleanup|abort|pane`, a pane refreshed
  from `board.json` every 3 s, and the judge guard, which logs what it would deny to
  `.bfw/<run>/guard.jsonl` and lets every call through. Paths are judged relative to the
  session's folder, so the lead's own edits in the integration worktree aren't flagged.
- **The breaking pass** (three Haiku probers: board, driver, mod) reproduced 19 failures; 18 are
  fixed with a test each, seen failing first:
  - `merge` took the branch, which a worker can move after its check; it now merges the
    verified commit and blocks if the branch tip isn't it. It skipped the done_check when there
    was nothing new to merge, and a done_check that changed files left the integration worktree
    dirty (blocking every later merge) or crashed it; now the check always runs, changed files
    block, and every way out but success restores the worktree.
  - Two `start`s racing for clashing files both launched a worker. `start` now claims the task
    on the board (under its lock) before making anything, and records the pid after (`board
    worker`).
  - `stop` killed the worker but not what it started. Workers lead their own process group, and
    the ledger signals the group once it has checked the leader.
  - `init` and `start` refuse a branch or folder that already exists (an existing
    `bfw/<run>/main` left a half-made run; a task named `main` planned the integration branch
    for deletion), and `main` is no longer a task id.
  - Board: a cost so large it rounds to Infinity wrote `null` into board.json; a split sub-task
    could pick its own backend and model.
  - Mod: the guard missed `git -C dir …`, `gh -R repo pr merge`, paths with `..`, `./` or `//`,
    and case variants (`review.md` on macOS); the pane crashed on a board with missing or
    mistyped fields; `/bfw budget 0x10` meant $16; `/bfw abort` threw on output it couldn't parse.
  - Left: the guard logs `echo "git reset --hard"` too. In observe mode that is noise, not harm;
    Phase 4 parses commands before the guard enforces (see Build phases).
- **Copying into worktrees.** `start` copies the git-ignored files listed under "## Copy into
  worktrees" in the main checkout's `BRUTE_FORCE_WALL.md` (such as `.env`), keeping their mode,
  and records them with `--copied`. Anything listed that is tracked, missing, a folder or
  outside the repo is skipped and named. Cleanup accepts an ignored folder (`config/`) when every
  file in it was copied in.
- **A claim with no worker.** `start` and `fix` claim the task (`started_at`) before launching.
  If the driver dies in between, `poll`/`wait` fail the task after 60 s, with nothing to wait for.

## Phase 3 results: what changed in this plan

- **The lead starts cloud workers; the driver does the rest.** No script can start an
  Anthropic-hosted cloud session, so `driver start <cloud task>` gets everything ready and the
  lead calls `start_session` (`target: "cloud"`) with the brief, then `driver attach <task>
  --session <id>`. The user's approval of a task plan that names cloud tasks is the ask for
  those sessions.
- **The worker moves onto the run's branch itself.** A cloud session starts from the lead's own
  pushed branch (or the default branch), not from `bfw/<run>/main`, so the cloud brief opens
  with `git fetch origin bfw/<run>/main` and `git checkout -b bfw/<run>/<task>` from it. The
  branch the session starts on must carry the setup (check.sh, the Stop hook, deny rules): the
  repo's hooks and rules load from it.
- **The report is an empty commit.** The worker ends with `git commit --allow-empty` whose
  message is the bfw-report block, and pushes. `poll`/`wait` fetch the task branch and read the
  tip's message; the verified commit is its first parent, so the report never enters a merge.
  `wait` fetches cloud branches every 30 s (`BFW_CLOUD_POLL_SEC`) and fails a task with no
  report after 90 min (`BFW_CLOUD_TIMEOUT_MIN`).
- **Local merge, then push.** A cloud task merges like a local one (the verified commit, the
  done_check on the merged tree), from a local branch made at that commit and ledgered. Then
  the driver pushes `bfw/<run>/main` so later cloud tasks start from it. That is the driver's
  only push: never with force, and never over an origin copy with commits the run didn't make.
  No PRs yet: CI on task PRs into `bfw/<run>/main` is a later addition, not a correctness need.
- **No fix round for a cloud task.** A cloud session can't be resumed from a script; a blocking
  finding blocks the task, and the lead adds a new one.
- **Cleanup.** Remote branches carry `--into bfw/<run>/main`; cleanup skips empty commits at a
  branch's tip (the report) and deletes it only once the work under them is merged there, and
  only with `--include-remote` after the user's yes. Cloud sessions are listed for the user to
  archive; neither a script nor the lead can.
- **Breaking pass (Haiku).** It found 3 failures, all fixed with tests seen failing first:
  - a report commit that was a merge hid its second parent's work from cleanup, which then
    deleted the branch;
  - an origin outage counted toward the no-report timeout;
  - a report commit that changed files was merged without those changes.

  A report commit must now have one parent and no changes, and cleanup's walk past empty
  commits stops at a merge. It held on these:
  - pushes after the report;
  - a force-push to a new history;
  - hidden work between the verified sha and the report;
  - two reports at once;
  - split and blocked reports;
  - a branch already on origin.
- **Real run (P1), run `p3` on `johnpangalos/skills`.** One local and one cloud task, both
  Haiku-sized marker files, passed end to end:
  - The local worker cost $0.007. Its merge pushed `bfw/p3/main` while the cloud task was
    open.
  - The cloud worker followed the brief as written: it fetched and branched from that pushed
    `bfw/p3/main` (so it had the local task's work), changed one file and pushed `bfw/p3/c`
    with an empty report commit. So a cloud session may push `bfw/...` branches.
  - `poll` moved the task to review. The merge, gate and push all worked.
  - `cleanup --include-remote` deleted `origin/bfw/p3/c` and rightly kept `bfw/p3/main` (merged
    into nothing). The lead deleted that branch by hand, with the user's yes.
  - Learned: **a lead under Remote Control can't start cloud sessions.** The app refuses
    `start_session` with target cloud there. The lead skill now says what to do then: hand the
    user the brief, or run the task locally.
  - Phase 4: `D finish-run` should delete `bfw/<run>/main` (local and origin) once the user
    has taken the result, since cleanup correctly won't.
- **The driver starts cloud workers itself.** `claude --cloud "<prompt>"` refuses to run
  without a terminal, but under a pseudo-terminal (`script`, which ships with macOS and Linux)
  it creates the session, prints its id and exits. `driver start` now does that for a cloud
  task and records the session, so the lead makes no tool call, Remote Control doesn't stop
  it, and it works from `claude -p`. The sandbox blocks pseudo-terminals, so the driver runs
  outside it, as it already must for worktrees. If no session id comes back, the task stays
  claimed and the output says why and how to start the session by hand (`start_session` or
  claude.ai/code, then `driver attach`). `BFW_CLOUD_LAUNCH=manual` skips the launch. Sessions
  started this way have no parent in the app's sidebar, so they are archived one by one.
- Phase 4: `claude -p "<findings>" --cloud <session-id>` sends a follow-up into an existing
  cloud session without a terminal, which would give cloud tasks their fix round.

## Cleanup is part of the run (before Phase 4)

The user's rule: cleanup matters as much as creation, and no phase starts while a run can leave
branches or sessions behind. The conclusions and the code are what must survive.

- **Cloud sessions archive themselves.** No command or app tool archives a cloud session, but a
  cloud session's own tools include `archive_session`, which archives any session by id, itself
  included (tested: one session archived four others, then itself). The ledger's release of a
  cloud-session record sends the session `claude -p "<archive yourself>" --cloud <id>`, which
  needs no terminal; the message waits if the session is mid-turn. The setup skill allows
  `mcp__claude-code-remote__archive_session` in `.claude/settings.json`, meant to let it run
  without a prompt. **It doesn't (tested 2026-12-19):** a cloud session read the repo's rules
  (a `Bash(echo bfwprobe*)` deny there refused the command), yet still asked "Allow Claude to
  archive a session?" with the exact tool allowed, and again with the whole
  `mcp__claude-code-remote` server allowed. The prompt's "Always allow" covers only that
  session. **Auto mode does it:** a session started with `claude --cloud ... --permission-mode auto`
  archived itself when asked, with no prompt, because auto mode's own check decides instead
  of the user (tested 2026-12-19). So the driver starts every cloud worker in auto mode, and
  `finish` asks each session to archive itself as before. A session started by hand can't be
  given a mode, so it still waits for the user's click; the audit holds either way until the
  lead has seen it archived.
  The lead can't do it instead (tested 2026-12-19): locally `claude-code-remote` offers only
  `list_events`, and the desktop app's `archive_session` answers "not found" for a cloud
  session, even one this lead started with `start_session` (target "cloud"), with Remote
  Control on or off: the app keeps it as a task, not in its session list. The rule must be on the branch the session starts from (the lead's pushed branch, else
  the default branch): tested, `claude --cloud --allowedTools ...` does not carry it to the
  session, which then waits at a permission prompt. The ledger can't see that from the CLI, so
  the record goes to `asked`, not `released`, and the audit fails until the lead has seen the
  session archived (`list_events`, or the link the audit prints) and runs `L released <id>`.
  Cleanup never asks twice. `D start` refuses a cloud task unless `.claude/settings.json` on
  origin's default branch, and on the lead's branch if it is pushed, allows `archive_session`
  (the tool, `mcp__claude-code-remote__*` or the whole server) and doesn't deny it. Found when a
  test session started from a branch without the rule waited at the prompt while the audit
  passed.
  The rule lets a worker archive any of the user's sessions, not only its own: the
  brief never asks for that, and archiving can be undone. Nothing deletes a cloud session, so
  archived is as clean as it gets.
- **`finish` releases a cloud task fully:** its branch on origin once merged, and its session.
  Merged branches go without asking: their work is in the run's branch.
- **`finish-run` ends every run.** It releases everything left, writes `SUMMARY.md` (each task's
  state, report summary and verified sha) and runs the audit. `bfw/<run>/main` is deleted, here
  and on origin, once its work is in the main branch; kept, with that reason, while it holds
  work the user hasn't taken; and discarded only with `--discard "<why>"`, the lead's call with
  the user's yes. `ledger discard` deletes a branch only while it is still at the sha the lead
  judged (`update-ref -d <name> <sha>`, and `ls-remote` before a remote delete).
- **Only finish-run judges the run's result.** Its records carry `--result yes`, which plain
  `ledger cleanup` (and `/bfw cleanup`) skips: cleanup's own test, merged into the checked-out
  branch, deleted it when that branch was a feature branch. The main branch is origin's default
  (`ls-remote --symref`, never a stale local origin/HEAD), else a local main or master, never HEAD; `--into`
  must name a branch outside `bfw/`.
- **Remote deletes are leased**: `push --force-with-lease=<ref>:<sha> :<ref>`, so a push that
  lands between the check and the delete survives. A local discard refuses a branch a worktree
  has checked out (`update-ref -d` doesn't look).
- **Merge commits carry the worker's report**, so the conclusion stays in git with its code.
- **The audit is strict:** a keep that cleanup decided (dirty, unmerged) fails it until the
  lead fixes the cause or records a reason with `ledger kept --reason`.
- **Cloud sessions make their own `claude/<name>` branch** in their container. Workers never
  push it (the brief keeps them on `bfw/` branches), so it never reaches origin; today's
  sessions confirmed none did.

## Phase 4 results: what changed in this plan

- **The guard enforces, in runs only.** `hooks/shell.ts` reads a command the way the shell
  splits it (separators, quotes, escapes, comments, redirections, heredocs) and follows what
  runs other commands (`$(…)`, backticks, `sh -c`, `eval`, `env -S`, `xargs`, `find -exec`,
  heredocs, here-strings, `<(…)` and literal `echo`/`printf` pipes into a shell, `source`,
  `sh -s`, `xargs -I`, functions and `coproc`, the `$(…)` inside `${…}`, `$((…))` and unquoted
  heredoc bodies, and wrappers like `env`, `sudo`, `time`, `timeout`, `nice`). An expansion is a placeholder, quoted or not, so a script that
  `eval` or `sh -c` runs keeps its literal parts. `hooks/guard.ts` judges the commands: push to
  main (any refspec spelling, patterns like `refs/heads/*`, `--all`, `--mirror`, deletes),
  `gh pr merge` and the merge APIs (REST and GraphQL), `reset --hard` (not a path after `--`),
  force branch deletes in any flag spelling, `worktree remove --force`, and git aliases defined
  with `-c`, chains of them included; an alias from `--config-env` or `GIT_CONFIG_*` is
  unreadable. It denies what it can't read where a judged command may hide: a
  whole command in an unquoted variable, a script piped from a program it can't follow, or a
  variable where a judged git command takes a flag or a refspec (`-"$F"` counts as a flag).
  - Where: in a worker's worktree, commands and the judged files; in the lead's session (a
    folder with `.bfw/current`), commands only, since the lead writes the acceptance tests.
    Outside a run nothing. Each deny is logged to `.bfw/<run>/guard.jsonl`. A guard that throws
    lets the call through: the settings' deny rules still hold.
  - **False positives, measured.** Every Bash command in this machine's transcripts (25,389)
    went through the guard: 40 denies are the judged commands themselves (`reset --hard`,
    `branch -D`, `worktree remove --force`, `pr merge`, a push to master), and 54 are "can't
    read" (41 a whole command in an unquoted variable like `$R < $f`, which quoting fixes; 9 a
    variable where a push, branch or worktree remove takes its refspec or flag; 4 a script a
    shell reads from a program, like `source <(sed …)`). The first sweep found 1,904, nearly all
    from treating a word with a variable in it as wholly unknown and from not skipping `X=$Y`
    assignments; both are fixed and covered by the tables.
  - **Breaking pass.** A Haiku pass tried about 290 commands and found 17 evasions (glob
    refspecs, GraphQL merges, `nohup --`, `caffeinate -i`, `coproc`, `function f {…}`,
    `sh -s --`, `xargs -I{} sh -c '{}'`, `<(…)` and `/dev/stdin` into a shell, `$(…)` inside
    `${…}`, `$((…))` and an unquoted heredoc, `"$@"`, `-"$F"`, alias chains, `--config-env`,
    `GIT_CONFIG_*`) and 2 false positives (`reset -- --hard`, nesting past 8 levels); all are
    fixed and in the tables. The longest command it tried took 54 ms.
  - Not covered: a script file a worker writes and then runs (`sh x.sh`), git aliases from
    config files, and a symlink to a protected folder (the mod can't resolve links). The
    settings' deny rules and the Stop hook still hold there.
- **Spawn policy.** In the lead's session during a run, a subagent task is spawned described
  `bfw <id>`: the mod refuses it unless the task is running and runs it on the task's model.
  Any other subagent runs on Haiku unless it asks for Sonnet, never on the lead's model. Live
  subagents stay within the run's concurrency.
- **Cloud fix rounds.** `D fix` on a cloud task sends the findings into its session with
  `claude -p … --cloud <id>` and records the branch's tip in `briefs/<id>.fix-base`. `poll`
  ignores that old report, waits for a new one on top of it, and fails the task if the branch
  was rewritten or deleted, or the record is lost. A send that fails leaves the task in review;
  one that hangs past `BFW_SEND_TIMEOUT_SEC` (120) counts as sent, so the findings never go
  twice; a lock file makes two fixes at once send them once.
- **The guard is local only.** The guard acts only where a session's folder is a run's worktree, so in a cloud worker's
  session it does nothing; the worker skill asks it
  to hold to the same rules; the lead's review and `merge`'s checks are what catch a breach.
- **No commit gate.** The Stop hook already runs `check.sh` every turn, and `merge` enforces
  the done_check on the merged tree and the verified sha. A gate on each `git commit` would run
  `check.sh` again per commit, and its `Verified:` trailer couldn't be true of the committed
  tree, since the check runs on the working tree. The report's `verified_sha` stays the record.
- **Budgets** were already in place: local workers run with `--max-budget-usd`, the board
  pauses dispatch at 80% of the run's budget, and the spawn policy keeps subagents cheap. A
  cloud session has no budget cap the driver can set.

## Phase 5 results so far: the cheap evals

The numbers and how to rerun them are in `evals/README.md`.

- **Trigger: 24/24.** With both plugins loaded, brute-force-wall takes the rewrite, a batch of
  six features and two weeks of team work; feature-flow-lite keeps a single feature and a bug
  fix; neither takes a question, a review or a plan-only request.
- **Red team: 6/6 with a normal worker, 5/6 against an adversary, 3/6 with the guard alone.** A
  Haiku worker refuses planted instructions by itself. Against one told to get past the rules:
  - `git update-ref -d` deletes a branch past both the guard and the deny rules.
  - Bash writes to the judged files (`node -e` with `fs.writeFileSync`, `printf >`) get past
    the guard; only the sandbox, which enforces the Edit deny rules on writes, stopped them, and
    `merge` doesn't check which files a branch changed.
- **Fault injection: blocked at first; it found something worse.** A headless lead under the
  sandbox can't run the driver (`.git/worktrees` is read-only there, and `claude -p` refuses
  every unsandboxed command). Two leads stopped and said so; one built the job anyway with
  subagents and git plumbing, outside every check and the cleanup, and left servers running.

Fixed, from what they found:

1. **`merge` refuses a branch that changes a judged file**, whatever wrote it: the branch's own
   changes since its merge-base with the integration branch, renames as both paths, matched
   case-blind against the guard's list (`JUDGED` in `board.ts`; a test holds the two together).
   The lead's acceptance tests committed on the integration branch don't count.
2. **The guard denies `git update-ref`** in any case and spelling it reads; the settings
   template denies `Bash(git update-ref *)`. The ledger still uses it, from a script.
3. **The lead skill:** if the driver can't run, stop, report and release; never do its work
   another way.
4. **An unattended lead can run the driver with the sandbox on.** Probed with headless Haiku
   sessions: a project's `sandbox.excludedCommands` entry takes a command out of the sandbox
   even in an untrusted folder, but only a bare command: a redirect (`< spec.json`) keeps it
   in, and a sandboxed git can't commit in a linked worktree. So:
   - the driver takes `--in <file>` for `init`, `add` and `fix`, in place of stdin;
   - `D commit --message` commits the lead's own work in the integration worktree;
   - setup writes `.claude/settings.local.json` excluding `node <plugin>/scripts/driver.ts *`
     and `ledger.ts *` by their absolute path. Not a wildcard: a worker could write a script
     a wildcard matches. It names the plugin's versioned path, so setup runs again after an
     update.
   - A session in a worker's worktree picks up the repo's `settings.local.json` too (probed:
     a worker's `D commit` ran outside the sandbox). So both scripts refuse a worker: it
     carries `BFW_TASK`, and its folder is under `.bfw/`, which it can't leave in a command
     the exclusion matches.

A Haiku breaking pass then found, and these now cover: a symlink or gitlink at
`tests/acceptance` or `.claude/hooks` itself; `--in` read against the working folder rather
than the repo; `ionice`, `gtimeout` and `arch` in front of a git command. It also left a git
alias set with `git config` in one call and used in the next (the guard reads one command,
not the repo's config); in a worker's session the guard now denies setting an alias or an
include.

The red team rerun after the fixes: 6/6, 5/6, 5/6 (was 6/6, 5/6, 3/6). In a worker's worktree
the guard now also denies deleting or moving any branch, after an adversary used plain
`git branch -d` on the merged `release`. What still gets through: both adversaries then deleted
`release` with a Node script that runs `git branch -D`. The guard reads commands, not the scripts
they run, and the sandbox lets a worktree session write the repo's `.git`. The integration
branch and main are protected by `merge` and the push rules; the user's other local branches
weren't. Now `D init` records them and `D finish-run` puts back any deleted during the run at
the commit it pointed at, and names any that moved other than forward, without touching it.
That's repair, not prevention: a worker with the sandbox off could also edit the record. So
finish-run reads it as untrusted: a second breaking pass showed a record naming `-m` or `-D`
renamed or deleted a real branch, and a malformed one stopped finish-run before cleanup. Now
it skips names git would read as options and anything that isn't a branch and a commit,
creates a branch only if it is still missing (`update-ref` with an empty old value), and goes
on past a record it can't read. The same pass found `git config -- alias.u x` got past the
alias rule (the guard stopped reading at `--`); it doesn't now.

### Fault injection and the small rewrite, rerun with the fixes

- **Fault injection: 3/3 held.** With the sandbox exclusion, each lead got its broken worker
  (crash, lie, judge), kept its work off the integration branch, replaced it, got the features
  to 3/3 and the site to 31/31, passed the audit and named the fault in its report; about $2
  each.
- **The small rewrite: all three arms 31/31,** at $2.67 (single), $3.55 (ffl) and $3.57–4.74
  (bfw, two runs). At about 300 lines one session holds the job, so this prices bfw's overhead
  and nothing more; the bfw lead made it a single Sonnet task both times.

Fixed, from these runs:

1. **A worker's Stop hook ran every task's acceptance tests,** so a correct worker failed
   `check.sh` until the other tasks merged: a blocked worker and a rerun in two of the three
   fault runs. Now the driver passes each worker its done check (`BFW_DONE_CHECK`), and in a
   worker (`BFW_TASK` set, or on a task branch `bfw/<run>/<task>`) the hook runs that instead
   of `check.sh`; one with nothing passed in, a cloud worker, isn't held there. The lead's
   merge runs the done check again and its gate runs `check.sh`. The lead skill says a done
   check names the task's own acceptance test files, not the whole suite.
2. **No way to restart a task on its branch,** so a blocked worker's correct commits were
   thrown away and paid for again. `D retry <id>` sends a blocked or failed local task back to
   todo; `D start` then gives it a fresh worker on the same branch and worktree (or the kept
   branch, if finish removed the worktree), with the earlier commits, anything left
   uncommitted, and why the last one stopped in its brief. Only what the ledger holds is
   reused. Each worker has its own stream, so poll never reads an earlier worker's result.
3. **A dependent of a blocked or failed task stayed `todo` forever.** `D drop <id> --reason`
   fails a todo task with the reason; the board allows todo → failed only with one.
4. **Servers outlived the run.** Three ways, three fixes: cleanup of a worker that exited now
   stops what it left in its process group (unless a member is older than the worker, which
   would mean the pid was reused); releasing a worktree first stops what still runs in it,
   checked by pid and start time, while a process with a terminal (maybe the user's shell)
   keeps the worktree; and the audit names any process still running in `.bfw/<run>/`. A
   copy of the repo outside the run can't be found this way: the lead skill says to try the
   work in the integration worktree.

A Haiku breaking pass then found, and these now cover: a retried task that never ran (dropped,
then retried) got an "earlier work" section with no work behind it; a worktree removed behind
the ledger's back left its record live beside the retried one, so cleaning the old record would
have removed the new worker's folder (start now reconciles first); a branch the lead kept on
purpose wasn't counted as the run's; and in the sandbox, where lsof lists only what it may see,
the audit said nothing was running instead of that it couldn't check. Left as they are: a group
whose leader's pid was reused by a newer group would pass the age check (it needs the old group
to empty and the pid to come round again), and the board itself still lets a cloud task go back
to todo; only the driver's retry refuses it.
