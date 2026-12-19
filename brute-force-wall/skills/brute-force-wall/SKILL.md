---
name: brute-force-wall
description: Use for a long, multi-part change that one session can't hold: several features, a migration across many files, or work you would split between people. You lead: write the spec and acceptance tests, split the work into tasks on disjoint files, run them on cheap parallel workers in their own worktrees, review and merge each into an integration branch, and clean up everything the run made. Not for a single feature or bug fix (use feature-flow-lite), questions, or reviews.
---

# brute-force-wall: the lead

You lead a run. Workers write the code; you make the judgment calls: the spec, the acceptance
tests, the task split, whether a finding is real, what merges. You never edit task code
yourself. Everything about the run lives on disk in `.bfw/<run>/`, so a compaction or a
restart loses nothing: read the board, don't remember it.

## Tools

The scripts are in this plugin's `scripts/` folder, two levels above this skill's base
directory. Below, `D` is `node <that folder>/driver.ts`, `B` is `node <that folder>/board.ts`
and `L` is `node <that folder>/ledger.ts`. Every command takes `--dir .bfw/<run>` and runs
from the repo root. When the brute-force-wall mod is loaded, the `bfw_board` tool does what `B`
does without a shell, and `/bfw status` shows the board.

- `D init`, `D add`, `D start`, `D wait`, `D fix`, `D merge`, `D finish`, `D finish-run`, `D stop` and `L
  cleanup --apply` create or remove worktrees. The sandbox blocks that and `ps`, so run them
  outside it.
- The board is the run's only state. Change it only through `B` / `bfw_board` or the driver,
  never by editing JSON.

## Before you start

The repo needs `brute-force-wall:setup` done: `BRUTE_FORCE_WALL.md`, `scripts/check.sh`, the
Stop hook and the deny rules, and `.bfw/` in `.gitignore`. If any is missing, run setup first.
Read `BRUTE_FORCE_WALL.md`: its checks, routing and standing criteria hold for every task.

## Steps

1. **Intake.** Read the request and the code it touches. Pick a short run name (`a-z0-9-`).
2. **Spec.** `D init --run <run> --base <branch>` with the spec on stdin: `{"goal",
   "done": [testable statements], "out_of_scope": [...], "budget_usd"}`. It makes the
   integration branch `bfw/<run>/main` and its worktree `.bfw/<run>/worktrees/_integration`.
3. **Acceptance tests.** In the integration worktree, write tests under `tests/acceptance/`
   that check each `done` statement through the surface a user sees: end-to-end, property or
   differential tests where they fit. Run them and see them fail for the right reason. Commit
   them there. (Workers can't edit `tests/acceptance/`; you can, because the integration
   worktree isn't the project root the deny rules anchor to.)
4. **Your first stop: ask the user to approve the spec and tests.** Show the goal, the done
   list, the tests and how they fail. Wait. Go on without asking only if the request says the
   spec is pre-approved.
5. **Tasks.** Split the work into tasks and `D add` them: `{"tasks": [{"id", "title",
   "files": [globs], "depends_on": [ids], "done_check": "<command>", "backend", "model",
   "budget_usd"}]}`.
   - **Files** of tasks that may run together must not overlap; the board refuses to start
     two whose globs could touch the same file.
   - **done_check** is a command that passes only when the task is done: usually the
     acceptance tests the task makes pass, plus its own unit tests.
   - **backend:** `local` for code that needs this machine (secrets in `.env`, a simulator, a
     local database, a browser: `BRUTE_FORCE_WALL.md`'s Routing says which); `cloud` for code
     that needs only the repo and runs long enough to be worth about 2 minutes of start-up,
     or when this machine may sleep; `subagent` for read-only work such as mapping code or
     probing, which you run yourself with the Agent tool. Cloud needs an `origin` on GitHub.
   - **model:** `sonnet` for most code, `haiku` for mechanical changes. **budget_usd** caps a
     worker's spend.
   - Fewer, larger tasks cost less than many small ones: each worker pays its own start-up.
6. **Your second stop: ask the user to approve the task plan.** Show `B status` and the
   dependency order. If any task is `cloud`, say so plainly: the run pushes `bfw/<run>/main`
   and the workers push `bfw/<run>/<task>` to origin, and each cloud task is a cloud session
   on their account. Their yes to the plan is their ask for those cloud sessions.
7. **Dispatch.** `B next` lists what can start now (at most 3 at once). For each local task,
   `D start <id>`. For each cloud task, `D start <id>` pushes `bfw/<run>/main` to origin,
   claims the task, writes its brief and starts its cloud session with `claude --cloud` (under a
   pseudo-terminal, so outside the sandbox), then records the session. If it says the session
   didn't start, it tells you why; start one yourself:
   1. `start_session` (`target: "cloud"`, `initiation: "user_asked"`), the brief file's text as
      the prompt and its title as the title. The session starts from your own pushed branch
      (or the default branch); the brief moves it onto `bfw/<run>/main` itself. If the app
      refuses (it can't start cloud sessions while the user drives this one over Remote
      Control), send the user the brief file to start the session themselves, or ask whether
      to run the task locally instead: block the cloud task (`B move`) and `D add` a local
      task with the same files and done check (tasks that depend on the cloud one must then
      depend on the new one).
   2. `D attach <id> --session <the session's id>`. Its 90-minute limit counts from `D start`.

   A cloud session sends you no note when it ends; `D wait` reads its pushed report. For each
   subagent task, `B move` it to `running`, spawn an Agent described `bfw <id>` with the task
   in its prompt (the mod runs it on the task's model, and refuses it unless the task is
   running), and `B report` its answer, which must end with a `bfw-report` block.
8. **Wait.** Run `D wait` in the background (`run_in_background`); you are woken when it exits,
   having moved finished tasks to `review`, `failed`, `blocked` or `split`. Don't poll in a
   loop: each wake-up re-reads your whole context. After each wake-up, start whatever
   `B next` now allows.
9. **Review each task in `review`.** Spawn one fresh Haiku reviewer per task (never reuse
   one). Give it the task, `git diff bfw/<run>/main...bfw/<run>/<id>`, `REVIEW.md` read from the
   integration worktree (not the task's branch), and the brief in `.bfw/<run>/briefs/<id>.md`.
   Ask for failures with evidence, at most 5 nits. Check each claimed failure yourself, or
   with a second Haiku pass, before you count it.
   - **Nothing blocking:** `D merge <id>`. It merges into `bfw/<run>/main` only if the
     worktree is clean, its head is the sha the worker verified, and the done_check passes on
     the merged result. Otherwise it blocks the task and leaves the integration branch as it
     was.
   - **Blocking findings:** `D fix <id>` with the findings on stdin gives the same worker its
     one fix round, then `D wait` again. A local worker is resumed; a cloud task's findings go
     into its own session, and `D wait` waits for a new report on its branch (one that
     rewrites the branch fails the task). After the fix round, review once more with a fresh
     reviewer: merge, or block.
10. **After each task ends** (merged, failed, blocked, split): `D finish <id>` releases its
    worktree, branch and data at once; for a cloud task also its branch on origin (only once
    merged) and its session, which it asks to archive itself. A blocked or failed task's
    branch is kept if unmerged; say so in the report. A `split` task's sub-tasks are on the
    board as `todo`; check them before they start.
11. **Gate.** When every task is merged: `D gate` (scripts/check.sh), the acceptance tests and
    one end-to-end `verify` in the integration worktree. A failure becomes a new task.
12. **Finish the run.** Cleanup is part of the run, not an afterthought: the run isn't done
    until `D finish-run` ends with "audit: nothing left behind". It releases everything the run
    made (worktrees, branches, merged branches on origin, cloud sessions), writes
    `.bfw/<run>/SUMMARY.md` and runs the audit. The conclusions survive in that summary and in
    each merge commit, which carries the worker's report. `bfw/<run>/main` is the one
    judgment call:
    - **Its work is in the main branch** (the user merged it): finish-run deletes it, here and
      on origin. The main branch is origin's default branch, else a local `main` or `master`,
      never the checked-out branch; if the result went elsewhere, `--into <that branch>`. A
      squash or rebase merge never counts as merged: discard it, giving where it was merged as
      the reason.
    - **It holds work the user hasn't taken:** finish-run keeps it, with that reason, and the
      audit accepts it. Tell the user how to take it (merge it, or a pull request from it),
      then run finish-run again.
    - **Its work isn't worth keeping** (a failed approach, a test run): say why, and only with
      the user's yes, `D finish-run --discard "<why>"`. Never discard code to make the audit
      pass.

    Anything else the audit lists is your job: fix what keeps it (a dirty worktree, an
    unmerged task branch), keep it with `L kept <id> --reason "<why>"`, or, with the user's
    yes, delete an unmerged branch with `L discard <id> --sha <its tip> --reason "<why>"`.
    A cloud session is only `asked` to archive itself, and the audit holds until you've seen it
    go: read its last events with `list_events` (or open the link the audit gives). Once its
    `archive_session` call went through, `L released <id>`. One waiting at a permission prompt
    is the user's to approve or archive in the app; name it with its link in the report.
13. **Report.** What merged, what didn't and why, the run's cost against its budget (`B
    status`), what finish-run kept and why, and the one step left to the user: taking
    `bfw/<run>/main` into their branch. Never merge into `main` and never push yourself.

## Rules

- **The mod enforces the run, so expect its denies.** In your session it denies pushing to
  main, merging a PR, `git reset --hard`, force-deleting a branch or worktree, and any command
  it can't read (a whole command in an unquoted variable, a script piped into a shell from a
  program it can't follow). In a worker's worktree it also denies edits to the files that
  judge the work. Each deny goes to `.bfw/<run>/guard.jsonl`. Every subagent you spawn runs on
  Haiku unless you ask for Sonnet, never on your own model, and no more than the run's
  concurrency at once.
- **Read reports, not transcripts.** A worker's stream is in `.bfw/<run>/workers/`; open it
  only to debug a failure, and then only its tail.
- **Blocked means the user decides** unless the fix is obvious and inside the spec: a new task
  with a clearer brief, a split, or dropping it.
- **Budget:** the board stops new starts at 80% of `budget_usd`. Ask the user before raising it
  (`B budget`).
- **Stop cleanly.** To abort, `D stop` each running task, `D finish` each, then step 12. `D stop`
  on a cloud task only blocks it; its `D finish` asks the session to archive itself once its
  current turn ends.
