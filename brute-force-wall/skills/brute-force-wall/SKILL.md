---
name: brute-force-wall
description: Use for a long, multi-part change that one session can't hold: several features, a migration across many files, work you would split between people, or an open-ended goal such as "make it faster" with a budget. You lead: write the spec and acceptance tests, split the work into tasks on disjoint files, run them on cheap parallel workers in their own worktrees, review and merge each into an integration branch, and clean up everything the run made. Not for a single feature or bug fix (use feature-flow-lite), questions, or reviews.
---

# brute-force-wall: the lead

You lead a run. Workers write the code; you make the judgment calls: the spec, the acceptance
tests, the task split, and what happens to a task that comes back to you. You edit task code
only for a task a worker found too big and you chose to do yourself (step 8). Everything about the run lives on disk in `.bfw/<run>/`, so a compaction or a
restart loses nothing: read the board, don't remember it.

## Tools

The scripts are in this plugin's `scripts/` folder, two levels above this skill's base
directory. Below, `D` is `node <that folder>/driver.ts`, `B` is `node <that folder>/board.ts`
and `L` is `node <that folder>/ledger.ts`. Every command takes `--dir .bfw/<run>` and runs
from the repo root. When the brute-force-wall mod is loaded, the `bfw_board` tool does what `B`
does without a shell, and `/bfw status` shows the board.

- `D` and `L` create and remove worktrees and check processes, which the sandbox blocks. Setup
  takes the two scripts out of the sandbox, but only for a bare command: one call each, no
  `cd`, no `&&`, no pipe or redirect. So give `D init`, `D add` and `D fix` their input with
  `--in <file>`, not on stdin, and commit your own work in the integration worktree with
  `D commit --message "<what>"` (a sandboxed git can't write there). The message goes in as
  given: end it with the attribution lines your own instructions ask for on a commit. Where setup's exclusion
  is missing, run them outside the sandbox. Write an `--in` file in a call of its own, then
  call the driver: a heredoc in the same call makes it sandboxed, and it refuses to run.
  `D answer` and `D split` take `--in` too. Never pipe their output either (`D gate | tail` is sandboxed too): it's short already, as
  `D gate` prints only the check's last 20 lines and `B status` one line a task.
- **If the driver can't run, stop.** Whatever stops it (the sandbox refuses it, a permission
  is denied, it fails in a way you can't fix inside the spec), report what blocks it and what
  would unblock it, release what the run made, and end there. Never do its work another way:
  no subagents in worktrees of your own, no merging by hand or with git plumbing. The board,
  `merge`'s checks and the cleanup audit are what make a run safe to leave alone.
- The board is the run's only state. Change it only through `B` / `bfw_board` or the driver,
  never by editing JSON.

## Which backends work here

`D init` says so when `claude` isn't signed in on this machine, as in a thread of a claude.ai
project and other cloud sessions that keep their sign-in to themselves. Then nothing can start
`claude -p` or `claude --cloud`: no `local` or `runner` tasks, no `D run`. **Use `cloud` tasks,
and do by hand what the driver can't:**

- **Start:** `D start <id> --approved "<what the user said yes to, with its limits>"` claims the
  task and writes its brief. Start a session with that brief as its whole prompt (in a project, a
  thread of its own: ask whoever starts threads for one), then `D attach <id> --session <its id>`.
  `--approved` is remembered for the next tasks. A project's thread may push only its own branch
  unless the user allowed others, so the brief has to carry their yes to `bfw/<run>/*`.
- **Wait:** `D wait` (or `D poll`) reads the report the worker pushes.
- **Review:** `D review <id>`, then spawn the reviewer it describes.
- **Fix, answer:** `D fix <id> --in <findings>` and `D answer <id> --in <text>` write the message
  and set the task running. Send that file to the worker's session, whole.
- **Cost:** record it after every report (step 9). No cloud task starts until you have.
- **Close:** archive the session yourself when the task is merged (`archive_session`; a project's
  thread can stay), then `D finish <id> --archived`.

Such a session may not load the repo's hooks and permission rules, so nothing holds the worker
to its checks but the brief. `D merge` still runs them all, so never merge another way.

## Before you start

The repo needs `brute-force-wall:setup` done: `BRUTE_FORCE_WALL.md`, `scripts/check.sh`, the
Stop hook and the deny rules, and `.bfw/` in `.gitignore`, all committed on the branch the run
starts from: workers start from that commit, and `D init` refuses while setup's files have
uncommitted changes. If any is missing, run setup first.
Read `BRUTE_FORCE_WALL.md`: its checks, routing and standing criteria hold for every task, and
its Working here section says how things run in this repo, earlier runs' lessons included.
Plan with it; the driver puts that section into every worker's brief.

## Steps

1. **Intake.** Read the request and the code it touches. Pick a short run name (`a-z0-9-`).
   If you can't list what done looks like before someone has looked (make it faster, find what
   breaks), give the spec a **focus** in step 2 and read "When the run has a focus" below.
2. **Spec.** `D init --run <run> --base <branch> --dir .bfw/<run> --in <spec file>`, the spec as `{"goal",
   "done": [testable statements], "out_of_scope": [...], "budget_usd", "lead_budget_usd",
   "concurrency": 6, "install", "merge_check"}`. `budget_usd` is the board's: workers and reviewers.
   `lead_budget_usd` is yours, for your own planning, measuring and fixing. **Expect yours to
   be the larger share, and that's the design working:** Haiku workers cost cents a task, and
   the judgment the run needs (the plan, the checks, deciding what to keep) is yours. A run
   whose lead spends $20 while its board spends $2 went as planned. If the user split the
   money, use their split; if they gave one total, give the board about a seventh (a sum of
   $80 is $10 for the board and $70 for you) and say so. init notes a split the other way.
   `install` is the command that installs dependencies from the lockfile (such as
   `npm ci` or `uv sync --locked`); the driver runs it in the integration worktree at init, so
   your own tests run there, in each task's worktree before its
   worker starts and in the integration worktree before each merge's check, since a task may
   change them. Leave it out only where nothing needs installing.
   For an open-ended run add `"focus"` and `"stop"`. The focus is a few sentences on what the run
   goes for and how to rank it; it goes into every worker's and reviewer's brief: "Make real pages
   faster. Rank by what a person would notice. Being slower than another browser is a hint, not a
   requirement." `stop` says when the run ends besides its budget: a time, or "a search finds
   nothing worth fixing". init refuses a focus without `stop` and `budget_usd`; `done` may then be
   empty, or hold what must stay true throughout.
   `merge_check` is a command that every merge's result must pass besides the tasks' own checks:
   the repo's wider tests, built and run on the combined code, in a few minutes at most (it stops
   at 15). A break that no single task's check looks at then blocks the merge that caused it,
   instead of turning up at the gate behind twenty others. See it pass on the base first, or the
   first merge blocks. Leave it out only for a run of a few small tasks.
   A finished run's name can be used again: `D init` moves its folder to `.bfw/<run>.<n>`. It makes the
   integration branch `bfw/<run>/main` and its worktree `.bfw/<run>/worktrees/_integration`.
3. **Acceptance tests.** (With a focus and an empty `done`, there may be none to write yet: each
   fix brings its own test.) In the integration worktree, write tests under `tests/acceptance/`
   that check each `done` statement through the surface a user sees: end-to-end, property or
   differential tests where they fit. Run them and see them fail for the right reason (for a
   port or a rewrite, where they pin today's behavior, see them pass on the old code). Commit
   them with `D commit`. (Workers can't edit `tests/acceptance/`; you can, because the integration
   worktree isn't the project root the deny rules anchor to.)
4. **Your first stop: ask the user to approve the spec and tests.** Show the goal, the done
   list, the tests and how they fail. Wait. Go on without asking only if the request says the
   spec is pre-approved. The yes must be the user's own, in this session: one relayed by
   another session doesn't count, and auto mode refuses `D run` on it. With a focus, this and
   step 6 are one stop: show the focus, the stop, both budgets, what is out of scope and the first
   tasks. Their yes covers the tasks you add later inside those; anything outside them is a new
   question.
5. **Tasks.** Cut the work into many small coding tasks, each one its worker can finish
   and check in one go, and `D add` them: `{"tasks": [{"id", "title", "brief", "files":
   [globs], "depends_on": [ids], "done_check": "<command>", "backend", "model",
   "budget_usd"}]}`.
   - **title and brief:** the title names the task in a few words (status shows 60 characters);
     the brief says in full what to change, where and what must stay the same. The worker and
     its reviewer get both, so nothing the worker needs goes only in the title. A speed task's
     brief also names two or three unrelated workloads and the repo's timing tests, and asks for
     their numbers before and after in the report.
   - **Size:** one slice of behavior, a few files, one slice of the acceptance tests. If you
     can't say in two sentences what a task changes, cut it again. Workers pick tasks up as
     slots free, so many small tasks keep every slot busy; a big one ties up a slot and fails
     whole.
   - **Order:** whatever the rest stands on (a scaffold, a shared type, a config) is its own
     first task, and the tasks that need it `depends_on` it. Everything else runs in parallel.
   - **Files** of tasks that may run together must not overlap; the board refuses to start
     two whose globs could touch the same file. Where two tasks change far-apart parts of one big
     file, `"may_overlap": [ids]` on either lets them run together. A real clash then blocks the
     second one's merge, so use it only where you have looked at both places.
   - **A few huge files that every task needs** make tasks wait for each other. Consider a first
     task that splits such a file, or adds the new module the others will work in.
   - **done_check** is a command that passes only when the task is done, on its branch alone:
     the acceptance test files for this task (named, not the whole suite: other tasks' tests
     fail until those tasks merge), its own unit tests, and cheap checks such as lint. A
     worker's Stop hook runs it every turn, and `merge` runs it again on the merged result.
     Every test in it must pass with only this task's files and those of the tasks it
     `depends_on`: a test that clicks a link a sibling adds needs that sibling in
     `depends_on`, or it stays out of the check. A check runs the code the way the product
     does (the same runtime, renderer or environment): a test in a different one misses what
     breaks only in the real one.
   - **A follow-up to an earlier task** lists every file it will need as its own, the earlier
     task's included: a worker that needs one more file has to stop and ask.
   - **Shared files** (the build config, the dependency manifest) belong to one task at a time. Fixes to
     them that later tasks turn up come back to you, so plan the shared config as early, small
     tasks, and expect to fix some of it yourself.
   - **A task whose check may already pass** (a check of output that an earlier task may
     already produce): run the check on the integration branch first, and cut a task only for
     what fails.
   - **model:** pick it by how hard the task is. `haiku` for most: the change is clear from the
     brief and the check would catch a mistake. `sonnet` where the worker has to find the cause
     itself, or a subtle mistake would pass the check (a search, a speed fix, concurrency);
     `opus` for the few where Sonnet fell short. A task still comes back to you when its worker
     finds it too big (step 8). (A `cloud` task runs on its session's own model instead.)
     **budget_usd** caps a worker's spend: about $1-2 for a Haiku
     task, more for a stronger model.
   - **Numbers that several tasks add to** (migrations, error codes, test ids, a version field):
     give each task a range of its own in its brief. Two tasks that both take the next free
     number merge without a conflict and break each other.
   - **backend:** `local`, which `D run` drives. `runner` (when you are a cloud session, when
     builds need a machine each, as in a Rust repo, or this machine can't run enough workers;
     needs an `origin` on GitHub), which `D run` also drives,
     on runners you start once (step 7). `cloud` (one cloud session per task, each a start and
     an archive for the user to approve: use `runner` instead for more than a task or two) and
     `subagent` (read-only work such as mapping code, which you run with the Agent tool) you
     start yourself, as in step 7. `runner` and `cloud` tasks put `bfw/<run>/main` on origin, and
     every merge with it: work that must stay private until it ships (a security fix in a public
     repo) can't be one.
   - **One worker first.** With a backend this repo hasn't used before, run one small task from
     start to merge before you start the rest: what is wrong with the setup then costs one worker,
     not all of them.
   - **Concurrency:** put `"concurrency": 6` in the spec at `D init` unless the user said
     otherwise: six local workers at once, each with its own builds and checks.
6. **Your second stop: ask the user to approve the task plan.** Show `B status` and the
   dependency order. If any task is `cloud`, say so plainly: the run pushes `bfw/<run>/main`
   and the workers push `bfw/<run>/<task>` to origin, and each cloud task is a cloud session
   on their account. Say what it may cost: nothing caps a single cloud session, and the budget
   stop only holds back new ones. Without figures of your own, count on $2 to $12 a session for a
   worker on a large model, and offer a limit on sessions. Their yes to the plan is their ask for those cloud sessions.
7. **Run.** `D run` in the background (`run_in_background`). It is the pull loop: whenever a
   slot is free it starts the next task the board allows, on a fresh worker in its own worktree.
   Each finished task gets a fresh Haiku reviewer with a throwaway checkout of the change, the
   dependencies installed: it builds it, tries it and shows each finding failing (it gets the
   brief, `REVIEW.md` from the integration branch and the diff; nothing it changes is kept). A passing review goes to `merge`, which merges into
   `bfw/<run>/main` only if the worktree is clean, its head is the sha the worker verified, the
   branch changes none of the files that judge the work, and the done_check passes on the
   merged result, as does the done_check of any merged task whose files it changes; then the task is finished at once (worktree, branch, Claude data, processes
   released), so a done worker leaves nothing behind. A failing review gets the same worker one
   fix round, then a fresh reviewer; a second failure blocks the task. A reviewer fails
   content, data or fixtures changed to make a check pass. Its diff names changed lockfiles
   without showing them, and its prompt is kept in `workers/` beside its log. Workers and reviewers count toward the run's
   cost, and `B status` shows each part. Before a merge's check, files an earlier build left
   in the integration worktree, which the task's `.gitignore` no longer hides, are moved to
   `.bfw/<run>/leftovers/<task>/` and named in the output. Don't poll: you are woken when `D
   run` exits:
   - **0, all tasks merged:** go to step 11.
   - **2, it needs you:** it names each task and why. A task that needs you waits while the
     others work, so you get them together once nothing else can move. Handle each (step 8),
     then `D run` in the background again; it picks up where it left off and never starts or
     reviews a task twice. (With `--timeout-sec` it also exits 2 at the timeout, workers still
     running.)

   Runner tasks: before `D run`, `D runners start --count <n> --approved "<text>"`, one runner per worker you want
   at once (board concurrency at least n). A runner runs one task at a time, so every worker
   has a cloud machine's CPU and RAM to itself. It pushes `bfw/<run>/runners`, the queue the driver writes, and starts each
   runner's cloud session; if it says one didn't start, start it with `start_session`
   (`target: "cloud"`, in auto mode if it takes a mode), the brief file it names as the
   prompt, then `D runners attach <name> --session <its id>`. That is the user's one approval
   per runner. `<text>` goes into each runner's brief: what the user said yes to in this session,
   with the time and money limits they set, and nothing they didn't say. Look at every runner
   session in its first two minutes: one may stop to ask, or wait at a permission prompt, and
   only the user can answer that, so give them its link. Later, `D runners` and the pane show how
   long each has had its task. Each runner session runs `.bfw/runner.ts` from the queue, which starts every
   task given to it as a fresh worker, on the task's model, on its machine and pushes the result
   with what it cost; `D run` then gives tasks to idle runners, reviews, fixes and merges them as it does
   local ones. `D runners` shows each runner and its tasks; a runner whose tasks stop reporting
   fails them after the cloud timeout, so look at its session. The runner sessions' own cost
   (a little each time they rerun the script) is the lead's, not on the board. `D finish-run`
   deletes the queue, and each runner then archives its session.

   Cloud and subagent tasks: `D start <id>` pushes `bfw/<run>/main` to origin, claims a cloud
   task, writes its brief and starts its cloud session with `claude --cloud`; if it says the
   session didn't start, start one with `start_session` (`target: "cloud"`, in auto mode if it
   takes a mode), the brief file as the prompt, then `D attach <id> --session <its id>` (if the
   app refuses, ask whether to run the task locally instead). Such a session may run in the
   cloud's default mode and ask the user about everything its settings don't allow, in every
   worker: when `D start` warns of that, tell the user before starting more, and offer to commit
   the setup skill's allow rules to the default branch. `D wait` reads a cloud task's pushed report. `D review <id>`
   makes the reviewer's checkout and prompt: spawn the fresh Haiku subagent it describes, then
   `D merge` or `D fix --in <findings file>`, and `D finish`. **A merge takes as long as all its
   checks** (install, the done check, those of tasks whose files it changes, `merge_check`):
   minutes, so run `D merge` and `D gate` in the background or with the longest time limit your
   shell has. One that was cut off anyway: run `D merge <id>` again, which first puts the
   integration worktree back. For a subagent
   task, `B move` it to `running`, spawn an Agent described `bfw <id>` with the task in its
   prompt, and `B report` its answer, which must end with a `bfw-report` block. `D run` leaves
   these to you and names them when nothing else can start.
   While it runs, or between runs:
   - **`D sync` brings the newest main branch in.** It merges it, runs every merged task's check
     and `merge_check` on the result, and keeps it only if all pass. Do it when main has moved on,
     and always before you measure or finish: the longer you wait, the more meets at once. If it
     conflicts or a check fails, `D sync resolve` leaves the merge in the integration worktree;
     fix it there, then `D sync continue` (or `D sync abort`). While `D run` works, run does the
     sync itself on its next pass, and comes back to you if it fails.
   - **`D offer <name> <a,b>` puts finished tasks on a branch of their own**, on the newest main
     branch, once their checks pass there. So the user can merge them while the run goes on;
     small batches are easier to look at, too. A commit of yours that they need (an acceptance
     test) goes in with `--with <commit>`. It stays on this machine:
     ask the user, and only with their yes `git push origin bfw/<run>/offer-<name>` or open a pull
     request from it. Once it is merged, `D sync` brings it back.
8. **When a task comes back to you.**
   - **Too big** (its reason starts `too big:`, with the worker's proposed split): do it
     yourself in the integration worktree, `D commit` it, then `D resolve <id> --reason
     "<what you did>"`, which marks it merged so its dependents can start, and releases its
     worktree; or give it a stronger worker: `D retry <id> --model sonnet`. You may also replace
     it with smaller tasks: `D add` them, have its dependents wait on them, and resolve it once
     they merge.
   - **A cloud task that is blocked on something small** (`needs:` a file, a question): `D edit
     <id> --files "<the whole new list>"` if it needs more files, then `D answer <id> --in <your
     answer>`. The same session goes on, and its fix round isn't spent. If its session went on
     without that and pushed a new report, `D poll` takes it up.
   - **Blocked by review or by merge:** read the reason. A retry (`D retry <id>`) if a fresh
     look should fix it, a Sonnet retry if Haiku can't, or do it yourself and resolve it. A
     retry keeps the branch and its commits, rebased onto `bfw/<run>/main`, so a fix you made
     there reaches the next worker (a conflict fails the start and leaves the branch
     unrebased). `--note "<text>"` puts a word from you in its brief.
   - **Blocked at its merge by something outside the task** (a missing install, a fix the
     check needed on the integration branch): fix that, then `D merge <id>` again and, once it
     merges, `D finish <id>`. While `D run` is working, `D remerge <id>` instead: run does both,
     so your merge never meets one of its own in the integration worktree. For the same reason,
     don't `D commit` while a merge is being checked.
   - **Its review was cut off** (you stopped `D run` while a reviewer worked, or it reached its $2 limit): `D rereview <id>`
     gives the same commit a fresh reviewer.
   - **A wrong plan** (a done check that needs a sibling's work, a missing dependency): `D edit
     <id> --done-check "<cmd>" --depends-on "<a,b>" --files "<a,b>"` (what is wrong of these) on a todo, blocked or failed task, then
     retry it.
   - **Failed** (a crash, no report): `D retry <id>`.
   - **A todo task that won't run** (its dependency was dropped): `D drop <id> --reason
     "<why>"`, so the board and the summary say why instead of leaving it waiting.
   - **Blocked on something only the user has** (a secret, a decision): ask them.
9. **Budget.** The board stops new starts at 80% of `budget_usd`, and `D run` then stops and says
   so. Ask the user before raising it (`B budget`).
   - **A cloud task's cost** isn't in its report, so you read it: `get_session` (the
     `claude-code-remote` tools) gives `external_metadata.usage.cost_usd` for a session, all it has
     cost so far. Record it with `D cost <id>=<usd> <id>=<usd>`. The figure moves only when a turn
     ends, so read it once the session is idle, and now and then while a long one runs. The board
     starts no new cloud task while a finished one's cost is missing. Without that tool, give your
     estimate from earlier tasks, or `<id>=unknown`, and tell the user the stop can't be relied on.
   - **Your own:** in a cloud session, `get_session` with no id gives yours, up to your last
     finished turn. Elsewhere, estimate. Record it at each stop with `D cost lead=<usd>`, runner
     sessions included, and ask the user before it would pass `lead_budget_usd`.
   - These are estimates at list prices, not a bill. Say so when you report them.

   Don't cut your own checking to save money, or raise the
   board's budget to make the split look even: a board that ends far under its budget is
   normal.
   - **A merged task that didn't help** (measuring showed no gain, or a loss): `D revert <id>
     --reason "<what you measured>"`. It reverts the task's merge on `bfw/<run>/main`, and the
     board and SUMMARY.md say it was reverted and why. Then `D gate`.
   - **Is it faster, or smaller?** `D compare --command "<cmd>" --build "<cmd>"` builds the main
     branch's version and the run's fresh and runs the command on both by turns. It says "real" with
     the size of the difference, or "noise". It times the command, or with `--read number` takes the
     last number the command prints. For one merged task alone, `--a <its merge commit>^1
     --b <its merge commit>`.
     For several commands on the same builds, make two scratch checkouts, build them, and name
     them with `--a` and `--b`; build both fresh again when you compare memory. The rules that
     keep a measurement honest:
     - Never compare with a number from earlier in the day, or from another machine: the machine
       itself changes speed.
     - Check small inputs too. What makes a big page faster often makes a small one slower.
     - Measure again after the merge, on `bfw/<run>/main`: two gains don't always add up.
     - Where something else gives the right answer (another browser, the old code), feed both
       random inputs and compare what comes out. It finds faults that no written test looks at.
   - **Another version to build or try** (the baseline, say): `D scratch <name>
     [--at <ref>]` makes a throwaway checkout under `.bfw/<run>/scratch/`, with the Copy into
     worktrees files. `D scratch <name> remove` deletes it, and finish-run deletes any left.
     Don't make worktrees of your own elsewhere: the guard won't let you force-remove them.
10. **Before you finish** a task `D run` didn't merge (blocked for good, failed, dropped): `D
    finish <id>` releases its worktree and data; its branch is kept while unmerged, so say so in
    the report. For a cloud task it also releases its branch on origin (only once merged) and
    asks its session to archive itself; if that fails, close it yourself and add `--archived`.
11. **Gate.** When every task is merged, first `D update`: it brings in what the main branch got
    since the run started, so you check and measure what will really be merged. It leaves a
    conflict for you to fix and `D commit`. A baseline measured before that no longer compares:
    measure it again at the commit it names. Then `D gate` (scripts/check.sh), the acceptance tests and
    one end-to-end `verify` in the integration worktree. A failure becomes a new task.
    - **A suite that takes more than about ten minutes is split over the runners**, so do this
      before you finish the run, and once about halfway as well. Add one `runner` task per
      runner whose brief is only "run part i of n and commit its results", with its own results
      file as its `files`, and a done check that the file holds a result for every test of that
      part (failing tests are results, not a failed task). Then read the files together. Timings
      are the exception: they need one quiet machine, one after another.
    - **"It failed before the run too" is a claim to check**, a worker's or your own: run that
      test on the base (`D scratch base`, built there), from inside that checkout, and make sure
      it's the base's own build that runs. A program started from another folder may load that
      folder's files.
    - **If the run was about speed or memory, look for what got slower elsewhere.** The workloads
      you meant to improve don't show it. Also measure a few that have nothing to do with the
      goal (other kinds of data, loops and sizes), on the base and on the branch, in turns on the
      same quiet machine. And compare the numbers inside the repo's timing tests, not only pass
      or fail: one that passes just under its limit here fails in the project's CI.
12. **Learn.** Add a line under Working here in the integration worktree's
    `BRUTE_FORCE_WALL.md` for each thing this run taught about working in this repo that a
    worker or a later lead would need (a setting, a tool's quirk, a check that has to run a
    certain way), and commit it with `D commit` before finishing, so it reaches the user's
    branch with the result. A lesson for the reviewer goes in your report as a line for the
    user to add to `REVIEW.md`, which you can't edit.
13. **Hand over by topic, if the owner takes pull requests** rather than one big merge (ask when
    you show the task plan). `D split --in <file>` with `{"groups": [{"branch", "tasks": [ids],
    "commits": [shas]}]}` makes a local branch per group on top of the main branch: one commit a
    task, without the run's setup files. Tasks that build on each other go in one group. It lists
    what no group took: your own fixes go in with `commits`, and so do the tests the owner wants.
    Check each branch by itself, then push it and open its pull request as the user agreed. Once
    they are merged, finish the run with `--discard "merged as <the pull requests>"`.
14. **Finish the run.** Cleanup is part of the run, not an afterthought: the run isn't done
    until `D finish-run` ends with "audit: nothing left behind". It releases everything the run
    made (worktrees, branches, merged branches on origin, cloud sessions), stops what still
    runs in a worktree it removes (a process with a terminal keeps the worktree instead), writes
    `.bfw/<run>/SUMMARY.md`, deletes the rebuildable build output merges set aside in
    `.bfw/<run>/leftovers/` (naming what it keeps there) and runs the audit, which also names any process still running in
    `.bfw/<run>/`. It also checks the user's own local branches
    against what `D init` recorded: one deleted during the run goes back where it was, and one
    that moved anywhere but forward is named ("moved during the run"). Put those in the
    report. The conclusions survive in that summary and in each merge commit, which carries the
    worker's report. `bfw/<run>/main` is the one judgment call:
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

    **Origin may refuse to delete branches** (a cloud session's access to GitHub often doesn't
    cover it). finish-run then keeps them on purpose, and the audit prints one command that
    deletes them, each only at the commit it judged. Give it to the user in your report to run in
    their own clone. Don't try another way around the refusal.

    Anything else the audit lists is your job: fix what keeps it (a dirty worktree, an
    unmerged task branch), keep it with `L kept <id>... --reason "<why>"`, or, with the user's
    yes, delete an unmerged branch with `L discard <id> --sha <its tip> --reason "<why>"`.
    A cloud session is only `asked` to archive itself, and the audit holds until you've seen it
    go: read its last events with `list_events` (or open the link the audit gives), then
    `L released <id>...`. The driver starts cloud workers in auto mode, where a session
    archives itself with no prompt. One started by hand (`start_session`, claude.ai/code)
    waits at a permission prompt: that's the user's to approve or archive; give them its link.
    A branch `D offer` made goes by the same rules: merged, it is deleted here and on origin; not
    merged yet, or squash-merged, the audit lists it, and you keep or discard it as above.
    Sessions you closed yourself, or project threads that can stay: `D finish-run --archived`.
15. **Report.** What merged, what was reverted, what didn't and why, the run's cost against its
    budget and your own spend against yours (`B status`; yours being the larger is expected), the lines you added under Working here and any you suggest for `REVIEW.md`, what
    finish-run kept, restored or found moved, and the one step left to the
    user: taking `bfw/<run>/main` into their branch. Never merge into `main` and never push
    yourself, except an offer's branch the user said yes to.

## When the run has a focus

Nothing here is a separate mode: the same board, tasks and checks, with you deciding what comes
next. Before each batch, ask what the focus needs most now: a search, a fix, or a measurement.

- **A search is a task.** Its `files` is one findings file (`docs/findings/startup.md`), its done
  check that the file exists and names, for each finding, how to see it, how much it matters by the
  focus and where in the code it comes from. Give each search one area, so two don't find the same.
  The findings files go into the result with the rest; if the user doesn't want them there, delete
  them in your last `D commit` (a later `D sync` would miss them: the searches' checks read them).
- **A finding becomes a task at once.** Run with `D run --wake <the searches>`: it returns as soon as
  one has merged, while the others go on. Read the findings, `D add` the fixes worth doing, and
  `D run` again. Don't wait for the other searches. (`D add` also works while `D run` does.)
- **Every fix brings a test** that fails without it, and a speed fix its `D compare` as well. One
  that measures as noise or worse goes back out: `D revert` with the numbers as its reason.
- **Show the user a fresh ranking after each batch:** what is fixed and by how much, what is left
  in order of the focus, what it cost, and what you do next. Then go on; it isn't a stop unless they
  answer. It is their chance to turn the run.
- **Deliver in small batches** with `D offer`, not all at the end.
- **Stop when `stop` says so**, or at the budget, and say which of the two it was. Finish what is in
  review, then step 11. Findings nobody fixed go in the report, in order.

## Rules

- **The mod enforces the run, so expect its denies.** In your session it denies pushing to main,
  merging a PR, `git reset --hard`, force-deleting a branch or worktree, `git update-ref`, and
  any command it can't read (a whole command in an unquoted variable, a script piped into a
  shell from a program it can't follow). In a worker's worktree it also denies edits to the
  files that judge the work, deleting or moving any branch, and setting a git alias or include
  (which would act in a later command it doesn't read). Each deny goes to
  `.bfw/<run>/guard.jsonl`. Every subagent you spawn runs on Haiku unless you ask for Sonnet,
  never on your own model, and no more than the run's concurrency at once.
- **Read reports, not transcripts.** A worker's stream is in `.bfw/<run>/workers/`; open it
  only to debug a failure, and then only its tail.
- **A possible security problem goes to the user, and nowhere else.** Not into a findings file, a
  task's title or brief, a commit, the board or an offer: those become public with the branch.
  Workers are told to name only the file and that you should look at it. Look yourself, tell the
  user in this session, and let them decide who fixes it and where.
- **A task that comes back is yours to decide** (step 8) when the fix is inside the spec: do it
  yourself, a stronger worker, smaller tasks, or dropping it. What needs the user (a secret, a
  change to the spec) goes to the user.
- **Run what you try inside the run.** A server you start to try the work runs in the
  integration worktree, never in a copy of the repo elsewhere: finish-run stops what still runs
  in the worktrees it removes, and nothing finds a copy outside them.
- **Budget:** the lead's share is the larger one, by design. The board stops new starts at 80%
  of `budget_usd`. Ask the user before raising it (`B budget`), and before your own
  spend passes `lead_budget_usd`. Cloud sessions' costs count only once you record them
  (`D cost`).
- **Stop cleanly.** To abort, stop `D run` (TaskStop), `D stop` each running task, `D finish`
  each, then step 14. `D stop`
  on a cloud task only blocks it; its `D finish` asks the session to archive itself once its
  current turn ends.
