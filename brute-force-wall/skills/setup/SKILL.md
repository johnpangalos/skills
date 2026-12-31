---
name: setup
description: Use once per repo before a brute-force-wall run, or when asked to set a repo up for long multi-agent runs. Installs the checks the workers can't edit: a Stop hook that runs the repo's cheap checks every turn, deny rules on the files that judge a change, a verify skill, REVIEW.md and the repo's BRUTE_FORCE_WALL.md, then proves the hook by breaking a test on purpose.
---

# brute-force-wall setup

A brute-force-wall run hands work to agents you don't watch. What keeps them honest is checks
that run every time and that they can't edit, not instructions, which an agent can skip or lose
after compaction. This skill installs those checks in one repo and proves the main one works. It
builds no features and changes no product code.

The templates are in `templates/` beside this file. Fill each `{{…}}` from the repo itself: its
CI workflow, package scripts or Makefile, and how its last few changes were tested
(`git log --stat`). Don't ask about what the repo answers. Where it doesn't, write your best guess
and list it in the report.

## What it installs

| Template | Installed as | What it does |
|---|---|---|
| `check.sh` | `scripts/check.sh` | The repo's cheap checks: lint, typecheck, fast tests. Under about 2 minutes, since it runs every turn. Slow suites stay in CI. |
| `stop-hook.sh` | `.claude/hooks/bfw-stop.sh` | Runs `scripts/check.sh` when Claude tries to end a turn; in a run's worker, the task's done check instead (the driver passes it in), since `check.sh` would run every task's acceptance tests. A failure exits 2 with the check's last 40 lines on stderr, so Claude keeps working. After 3 failures in one session it lets the turn end with a note; CI catches what gets through. It keeps its counter in `$TMPDIR`, never in the repo. With no `check.sh` it lets Claude stop. |
| `settings.json` | merged into `.claude/settings.json` | Denies Claude's Edit and Write tools on `tests/acceptance/`, `REVIEW.md`, `scripts/check.sh`, `.claude/hooks/` and `.claude/settings.json`. Denies `git reset --hard`, `git clean`, `git branch -D`, `git update-ref`, `git worktree remove --force`, force pushes, pushes to `main` and `gh pr merge`. Allows what a worker does on every task: edits, `git add`, `commit` and `push origin bfw/*`, and `scripts/check.sh`. A cloud worker the lead had to start with `start_session` may run in the cloud's default mode, which otherwise asks the user about each of these, in every worker. Add an allow rule for each build, install and test command in `BRUTE_FORCE_WALL.md`'s Checks and Working here, as workers type it (with its env-var prefix, such as `Bash(FOO=* node test/*)`), never a bare interpreter such as `Bash(node *)`. Allows a runner session's two commands, fetching its script (`git restore --source=refs/bfw/runners`) and running it (`node .bfw/runner.ts`), so a runner asks nothing while the run goes on. Allows `mcp__claude-code-remote__archive_session` (a cloud session asks before that tool anyway, unless it runs in auto mode, which is how the driver starts cloud workers). Registers the Stop hook with a 600 s timeout, room for a build and a browser check; the hook stops whatever its check left running. |
| `settings.local.json` | merged into `.claude/settings.local.json` | Runs the driver and the ledger outside the sandbox (`sandbox.excludedCommands`), so a lead can create worktrees with the sandbox on, unattended too. `{{SCRIPTS}}` is the absolute path of this plugin's `scripts/` folder, two levels above this skill's base directory. The path, not a wildcard: a worker could write a script a wildcard matches. A session in a worker's worktree picks the file up too, so both scripts refuse to run for a worker (it carries `BFW_TASK` and works under `.bfw/`). The path holds the plugin's version, so run setup again after updating the plugin. |
| `verify/SKILL.md` | `.claude/skills/verify/SKILL.md` | How to install, start and seed the app from a fresh clone with no screen, exercise a change, try one input that should fail, and keep the output. |
| `REVIEW.md` | `REVIEW.md` | What the reviewer counts as a failure, the evidence it needs, the patterns that recur here, what CI already checks, and a cap of 5 nits. |
| `BRUTE_FORCE_WALL.md` | `BRUTE_FORCE_WALL.md` | What holds for every run here: the checks; under Working here, the repo's language, tools and settings, what its checks need in the sandbox, and what runs learned (every worker's brief carries that section); what must run on this machine and what can run in the cloud; the protected paths; the standing criteria. |
| `cloud-setup.sh` | `scripts/cloud-setup.sh` | The cloud environment's setup script: installs dependencies, holds no secrets. |
| `sandbox-browser.ts` | merged into the base `test` the repo's Playwright tests import | Optional: only where checks drive Chromium with Playwright, which dies at launch inside Claude Code's macOS sandbox. It gives each test its own single-process browser there; outside the sandbox nothing changes. |

**Merge, never overwrite.** Into an existing `.claude/settings.json`, add the allow and deny
rules and the Stop hook beside what is there; into `.claude/settings.local.json`, the two
excluded commands. Keep every existing rule, hook and entry, and drop exact duplicates.

**Why each piece:**

- **The deny rules bind tools.** A shell command that writes a protected file can still get past
  them (Claude Code's sandbox, where it is on, stops most of these). That is why the driver's
  `merge` refuses a branch that changed one, and the Stop hook, CI and branch protection back
  them up.
- **Writes to `.claude/` ask first.** They usually ask for your approval; that is expected.
  In auto mode a write to `.claude/settings.json` or `.claude/settings.local.json` is refused
  outright: the first changes Claude's own rules, the second takes commands out of the sandbox.
  Don't work around it (no copying it in another way, no edit to a formatter's ignore file).
  Give the user the one command that creates each, a `cp` of the filled template, or for an
  existing file the merged content, and wait for them to say it is done. Without
  `settings.local.json` every driver call needs the user's approval outside the sandbox. The template is
  written as prettier writes JSON; if the repo's formatter still wants a change, put its
  command on that file in the same step.

## Steps

1. Read the CI workflow, package scripts or Makefile, and `git log --stat -10`. Settle the
   cheap checks and the full checks.
2. Write `scripts/check.sh`. Run it. It must pass on the current tree and take under about
   2 minutes. If the tree fails it, stop and report: the hook would trap every session. If one
   of the repo's own checks already fails on the base, leave it out of `check.sh` and name it
   in the report, rather than stopping.
   Where this session runs in Claude Code's sandbox (`SANDBOX_RUNTIME=1`; a macOS or Linux
   machine with the sandbox on), run it inside the sandbox too, as a worker will, and the slower
   checks a task's done check may use (a browser test, a dev server). Fix what fails only there
   in the command or the repo, not in the sandbox's settings: a tool that writes outside the
   repo and `$TMPDIR` is pointed into `$TMPDIR` by its own setting or environment variable, and
   Playwright's Chromium takes `sandbox-browser.ts`. Write each fix as a line under Working
   here. With no sandbox (a cloud container, say), skip this; `settings.local.json`'s
   exclusions then change nothing, and Working here says the checks run unsandboxed.
3. Install the hook and merge both settings files. Add `.bfw/` to `.gitignore`: a run keeps
   its board, ledger, worker streams and worktrees there, and the driver refuses a repo that
   would track them. Add `.bfw/` as well to the ignores of every tool `check.sh` runs that
   walks the tree without reading `.gitignore` (linters, test runners and typecheckers often
   don't). The run's worktrees are nested checkouts under `.bfw/`; without this the lead's own
   `check.sh` picks up their files and fails. Check `git check-ignore -q .claude/settings.local.json`, and add it too
   if it isn't ignored: it holds this machine's paths.
4. Write the verify skill. Run its steps once from a clean checkout (`git worktree add` into
   `$TMPDIR`). Note what was slow or flaky, then remove the worktree.
5. Write `REVIEW.md` and `BRUTE_FORCE_WALL.md`. Under Working here, put what this repo's
   own files and step 2 taught you: the language and tools, how to run one test, the fixes the
   sandbox needed. For the cloud routing, note what needs secrets,
   a simulator, a local database or a browser. Under Rebuildable, list the folders in
   `.gitignore` that a build or install recreates and that the default list (in the template)
   lacks, such as a generated-code folder. Never list what holds work or secrets: `.env`, a
   local database, notes. Under Copy into worktrees, list the ignored files a fresh checkout
   needs to build and test, such as `.env` or a local config file; leave it empty if none.
6. **Prove the hook.**
   1. Break one fast test on purpose.
   2. Run `printf '{"session_id":"bfw-setup-proof"}' | CLAUDE_PROJECT_DIR=$PWD sh .claude/hooks/bfw-stop.sh`
      and see exit 2 with the failure on stderr.
   3. Restore the test, run it again, and see exit 0.
   4. Remove `$TMPDIR/bfw-stop-bfw-setup-proof*`.
   5. Check that `git status` shows only the files this skill added.

## Where these checks don't reach

A cloud session may load none of this: a thread of a claude.ai project, for one, can run without
the repo's hooks and permission rules. There the Stop hook holds no worker and the deny rules
deny nothing. The worker's brief tells it to run its done check itself, and the driver's `merge`
runs every check again and refuses a branch that changed what judges it. Say so in the report if
the runs here will use such sessions.

## Outside the repo

You do these, since they live on GitHub. Suggest them in the report with the exact settings:

- **CODEOWNERS** on `.github/`, `.claude/`, `scripts/check.sh`, `tests/acceptance/`, `REVIEW.md`
  and the build manifests. Use the user's own handle, never a guess.
- **Branch protection on the default branch:**
  - require a PR, the CI job by name, and code-owner review;
  - require conversations resolved and an up-to-date branch;
  - dismiss approvals on new commits;
  - no admin bypass.

  The deny rules don't reach every cloud session, so branch protection is what actually stops a
  merge.

## Report

What was installed where, the checks `scripts/check.sh` runs and how long it took, the proof
(exit 2 on the broken test, exit 0 after), every `{{…}}` you had to guess, and the two GitHub
settings above. Commit the setup on the branch a run will start from, unless the user asked to
commit it themselves: workers start from that commit, so the driver's `init` refuses while
`scripts/check.sh`, `REVIEW.md`, `.claude/hooks/` or `.claude/settings.json` has uncommitted
changes. Say too that cloud sessions read
`.claude/settings.json` from the branch they start on (the pushed default branch, or the lead's
branch if it is pushed): until the archive rule is committed and pushed there, `D start`
refuses the cloud tasks it would start itself, and until the allow rules are, each cloud worker may ask the user about
every edit, push and check. If the run will have cloud tasks, offer to commit the settings to
the default branch too, and push only with the user's yes.
