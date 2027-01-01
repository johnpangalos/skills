// brute-force-wall's local driver: starts and tracks `claude -p` workers in their own worktrees,
// merges their branches into the run's integration branch, and releases what they used. Every
// worktree, branch, process and Claude data folder goes through the ledger (ledger.ts) first.
//
//   node driver.ts init --run <run> --base <ref> --dir .bfw/<run>   spec JSON on stdin or --in
//   node driver.ts add --dir …                                      tasks JSON on stdin or --in
//   node driver.ts commit --message <text> --dir …  the lead's own work in the integration worktree
//   node driver.ts start <task> --dir …       a worktree on bfw/<run>/<task>, then the worker
//   node driver.ts poll --dir …               read finished workers' results into the board
//   node driver.ts wait [--timeout-sec n] …   poll until a running task finishes (default 600 s)
//   node driver.ts run [--timeout-sec n] …    the pull loop: keep the board's concurrency of local
//                                             workers busy, review each finished task with a fresh
//                                             Haiku reviewer, merge and release what passes, and
//                                             return when the lead is needed or all is merged
//   node driver.ts fix <task> --dir …         give a reviewed task's worker the findings on
//                                             stdin or --in: its one fix round (a local worker is
//                                             resumed, a cloud session gets them as a message)
//   node driver.ts answer <task> --dir …      tell a blocked cloud task's session to go on
//   node driver.ts review <task> --dir …      a checkout and a prompt for a cloud task's reviewer
//   node driver.ts cost <task>=<usd>… --dir …   what cloud sessions (and the lead) have cost so far
//   node driver.ts update --dir …             merge the main branch into bfw/<run>/main
//   node driver.ts split --dir …              a branch per named group of merged tasks
//   node driver.ts merge <task> --dir …       merge into bfw/<run>/main if its done_check passes
//                                             (a task blocked at its merge can be tried again)
//   node driver.ts remerge <task> --dir …     the same, done by a run that is working
//   node driver.ts rereview <task> --dir …    a fresh reviewer for a task whose review was cut off
//   node driver.ts finish <task> --dir …      release the task's worktree, branch, data, process
//   node driver.ts stop <task> --dir …        stop a running worker; the task is blocked
//   node driver.ts retry <task> [--model m] [--note text] …   a blocked or failed task back to
//                                             todo: its next worker starts on the same branch,
//                                             brought up to date with bfw/<run>/main
//   node driver.ts edit <task> [--done-check c] [--depends-on a,b] …   change a waiting task
//   node driver.ts resolve <task> --reason <what you did> …   a blocked or failed task whose
//                                             work the lead did itself, committed on the
//                                             integration branch: merged, and released
//   node driver.ts drop <task> --reason <why> --dir …   retire a todo task: it fails, with why
//   node driver.ts gate --dir …               scripts/check.sh on the integration worktree
//   node driver.ts sync [--from <branch>] --dir …   the newest main branch, merged into the run's
//   node driver.ts compare --command <cmd> --dir …  one command on two builds, by turns
//   node driver.ts offer <name> <task,...> --dir …  a branch with only those merged tasks
//   node driver.ts runners start --count <n> --approved <text> --dir …   cloud runners: sessions that each run one
//                                             task at a time as a fresh worker on its own machine
//   node driver.ts runners attach <name> --session <id> --dir …   record a runner started by hand
//   node driver.ts runners --dir …            each runner, its session and its tasks
//
// Run it from the repo. Branch names: bfw/<run>/main for the run, bfw/<run>/<task> for tasks (git
// can't hold a branch bfw/<run> beside branches under it). The driver pushes only the run's own
// branches and never opens PRs; removal is the ledger's job, with its safety checks.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { basename, dirname, join, matchesGlob, relative, resolve } from "node:path";
import { type Board, boardOp, Fail, JUDGED, readBoard, revertProblem, type Task, whyNot } from "./board.ts";
import { lastNumber, MIN_PAIRS, verdict } from "./compare.ts";
import { REBUILDABLE, repoRebuildable } from "./rebuildable.ts";

const LEDGER = new URL("./ledger.ts", import.meta.url).pathname;
const BRIEF = new URL("../skills/worker/brief.md", import.meta.url).pathname;
const CLOUD_BRIEF = new URL("../skills/worker/cloud-brief.md", import.meta.url).pathname;
const RUNNER_BRIEF = new URL("../skills/worker/runner-brief.md", import.meta.url).pathname;
const RUNNER = new URL("./runner.ts", import.meta.url).pathname;
const INTEGRATION = "_integration";
const TOOLS = "Bash,Read,Edit,Write,Glob,Grep,Agent,Skill";
const RUN_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
// Variables that would make a worker think it is a child of the lead's session.
const PARENT_ENV = ["CLAUDECODE", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_SUBAGENT_MODEL", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_CHILD_SESSION"];

const USAGE = `usage: node driver.ts <command> --dir <.bfw/run>, from the repo
  init --run <run> --base <ref>   (spec JSON on stdin) the board, bfw/<run>/main and its worktree
                                  (--dir may be left out: it is .bfw/<run>)
  add                             (tasks JSON on stdin) add tasks to the board
  commit --message <text>         commit everything in the integration worktree (your own work)
  start <task>                    start a local worker on the task
  poll                            read finished workers into the board
  wait [--timeout-sec <n>]        poll until a running task finishes, or n seconds (600) pass
  run [--timeout-sec <n>] [--wake <a,b>]
                                  start ready local tasks up to the board's concurrency, review each
                                  finished one with a fresh Haiku reviewer, merge and finish what
                                  passes (a failing review gets one fix round), and keep going;
                                  exit 0 when every task is merged, 2 when nothing more happens
                                  without the lead (a task that needs it waits for the rest to
                                  finish first), at the timeout, or as soon as one of the --wake
                                  tasks has merged or needs you (a search whose findings become new
                                  tasks, say); the workers keep going, so add and run again
  fix <task> [--by-hand]          (findings as text on stdin) resume the worker for its fix round.
                                  A cloud session gets them as a message; --by-hand (and wherever
                                  claude isn't signed in) writes that message for you to send
  answer <task> [--by-hand]       (your answer on stdin) a blocked cloud task's session goes on
                                  with it: the task runs again until its next report
  review <task>                   a cloud task in review: a checkout of its commit with the
                                  dependencies installed, and the prompt for a fresh reviewer you spawn
  cost <task>=<usd> ... [lead=<usd>]
                                  what each cloud task's session has cost in all so far (or
                                  =unknown), and what you have: the budget stop counts it
  merge <task>                    merge a reviewed task into bfw/<run>/main if its check passes; a
                                  task blocked at its merge (it has a verified sha) is tried again
  remerge <task>                  have run merge a task blocked at its merge again: use it instead
                                  of merge while run is working
  rereview <task>                 a fresh reviewer for a task whose reviewer was cut off before its
                                  verdict (run was stopped, say)
  finish <task> [--archived]      release the task's worktree, branch, Claude data and process;
                                  for a cloud task also its merged branch on origin and its session
                                  (--archived: you closed the session yourself, so don't ask it)
  update [--from <ref>] | update --abort
                                  merge the main branch (or <ref>) into bfw/<run>/main; a conflict
                                  is left for you to fix and commit, or to abort
  split [--onto <ref>]            ({"groups": [{"branch", "tasks": [ids], "commits": [shas]}]} on
                                  stdin) a local branch per group, from the main branch, holding only
                                  those tasks' changes and those commits of yours
  finish-run [--into <ref>] [--discard "<why>"] [--archived]
                                  release everything the run made and write SUMMARY.md; keep
                                  bfw/<run>/main while its work isn't in <ref> (default origin's
                                  main branch), unless --discard, the lead's call with the user's yes
  stop <task>                     stop a running worker (a cloud task: block it; you stop the session)
  retry <task> [--model <m>] [--note <text>]
                                  a blocked or failed local task back to todo; start then gives it a
                                  fresh worker on its own branch and worktree, earlier work kept and
                                  brought up to date with bfw/<run>/main, on model m if given (a
                                  stronger one for a task found too big), the note in its brief
  edit <task> [--done-check <cmd>] [--depends-on <a,b>] [--files <a,b>] [--may-overlap <a,b>]
                                  change a todo, blocked or failed task's done check, dependencies or
                                  files; --may-overlap names tasks it may run beside though their
                                  files clash ("" for none)
  resolve <task> --reason <what>  a blocked or failed task whose work you did yourself and
                                  committed in the integration worktree: merged, then released
  drop <task> --reason <why>      retire a todo task (one whose dependency won't merge): it fails
  revert <task> --reason <why>    take a merged task's change back out of bfw/<run>/main (a revert
                                  commit of its merge); the board and SUMMARY.md say why
  sync [--from <branch>]          merge the newest main branch (origin's default, or <branch>) into
                                  bfw/<run>/main, then run install, every merged task's done check
                                  and merge_check: it stays only if they all pass. While run is
                                  working, run does it on its next pass, and stops for you if it fails
  sync resolve [--from <branch>]  the same, but a conflict or a failed check stays in the integration
                                  worktree for you to fix; then
  sync continue                   run the checks again and commit it, or
  sync abort                      put the integration worktree back as it was
  compare --command "<cmd>" [--build "<cmd>"] [--a <ref>] [--b <ref>] [--pairs <n>]
          [--read time|number] [--better less|more] [--timeout-sec <n>]
                                  run <cmd> on two builds by turns (10 pairs) and say whether the
                                  difference is real or noise. a is by default the main branch's
                                  commit the run last brought in (its base before a sync), b is
                                  bfw/<run>/main. Each gets a fresh checkout, install and --build,
                                  deleted afterwards; the name of a scratch checkout uses that one as
                                  it stands. It times <cmd>, or with --read number takes the last
                                  number <cmd> prints; less is better unless --better more. Every
                                  result is kept in .bfw/<run>/measures.jsonl
  offer <name> <a,b> [--with <commit,...>] [--onto <branch>]
                                  a branch bfw/<run>/offer-<name> on the newest main branch (or
                                  <branch>) with only those merged tasks, and your own commits named
                                  by --with (an acceptance test they need), for merging while the run
                                  goes on. It is made only if the tasks' done checks and merge_check
                                  pass on it. It isn't pushed: that takes the user's yes. Pushed
                                  under its own name, finish-run deletes it there once it is merged
  scratch <name> [--at <ref>]     a throwaway checkout of <ref> (default: the main branch's commit the
                                  run last brought in, its base before a sync) at
                                  .bfw/<run>/scratch/<name>, to build or measure another version;
                                  \`scratch <name> remove\` deletes it; finish-run deletes them all
  start <cloud task> [--approved "<text>"]
                                  <text> says what the user said yes to; it goes into this and
                                  every later cloud task's brief
  attach <task> --session <id>    record the cloud session started for a cloud task
  runners start --count <n> --approved "<text>"
                                  start n cloud runners, each running one runner task at a time as
                                  a fresh worker on its own machine, so no two workers share a CPU:
                                  one session start to approve per runner, not per task; run then
                                  drives runner tasks like local ones. <text> says what the user
                                  said yes to, with its limits; it opens each runner's brief
  runners attach <name> --session <id>
                                  record the cloud session started by hand for a runner
  runners                         each runner, its session and the tasks it has
  gate                            run scripts/check.sh on the integration worktree
init, add, fix, answer and split also take --in <file> in place of stdin: a command with no redirect can run
outside the sandbox through a sandbox.excludedCommands entry`;

// flags that take no value
const SWITCHES = new Set(["by-hand", "archived", "abort"]);

type Ctx = { dir: string; run: string; repo: string; flags: Record<string, string> };

// This process's own name for what it fetched last: FETCH_HEAD is shared, so another fetch in
// the same repo (the lead's, a second driver command) could replace it before it is read.
const FETCHED = `refs/bfw-fetched/p${process.pid}`;
process.on("exit", () => void spawnSync("git", ["update-ref", "-d", FETCHED], { stdio: "ignore" }));

function main(argv: string[]): number | Promise<number> {
  const pos: string[] = [];
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--help") return out(`${USAGE}\n`);
    if (SWITCHES.has(a.slice(2)) && a.startsWith("--")) {
      flags[a.slice(2)] = "yes";
      continue;
    }
    if (a.startsWith("--")) {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) throw new Fail(`${a} needs a value`);
      if (a.slice(2) in flags) throw new Fail(`${a} given twice`);
      flags[a.slice(2)] = v;
      i++;
    } else pos.push(a);
  }
  const cmd = pos.shift() ?? "";
  const fn = CMDS[cmd];
  if (fn === undefined) throw new Fail(`unknown command ${JSON.stringify(cmd)}\n${USAGE}`);
  if (!flags.dir && cmd === "init" && RUN_ID.test(flags.run ?? "")) flags.dir = join(".bfw", flags.run!);
  if (!flags.dir) throw new Fail(`--dir <run folder> is required\n${USAGE}`);
  // Setup takes this script out of the sandbox for the lead's session, and a session in a
  // worker's worktree picks that up too, so it refuses a worker here: workers carry BFW_TASK,
  // and their working folder is under .bfw/, which they can't leave in an excluded command.
  if (process.env.BFW_TASK !== undefined || /(^|\/)\.bfw(\/|$)/.test(realpathSync(process.cwd())))
    throw new Fail("only the lead runs this, from the repo root: a worker reports to the lead instead");
  // Inside the sandbox it fails partway (git can't write to .git/worktrees) and starts workers
  // that can't commit, so it stops before doing anything: the call didn't match setup's exclusion.
  if (process.env.SANDBOX_RUNTIME === "1")
    throw new Fail("this ran inside Claude Code's sandbox, where it can't work. Run it as a bare command (one call, no `cd`, `&&`, `;`, pipe, heredoc or redirect: write an --in file in a call of its own first) so setup's sandbox exclusion matches, or outside the sandbox");
  const repo = git(process.cwd(), "rev-parse", "--show-toplevel");
  if (repo.code !== 0) throw new Fail("run the driver from inside the repo");
  const dir = resolve(flags.dir);
  const ctx: Ctx = { dir: existsSync(dir) ? realpathSync(dir) : dir, run: basename(dir), repo: realpathSync(repo.out.trim()), flags };
  return fn(ctx, pos);
}

const CMDS: Record<string, (c: Ctx, pos: string[]) => number | Promise<number>> = { init, add, commit, start, attach, poll, wait, run, fix, answer, review: reviewByHand, cost, merge, update, split, finish, "finish-run": finishRun, stop, retry, edit, resolve: resolveTask, rereview, remerge, drop, revert, scratch, sync, compare, offer, runners, gate };

// ---------- commands ----------

function init(c: Ctx): number {
  if (c.flags.run !== c.run) throw new Fail(`--run ${c.flags.run} doesn't match the folder name ${c.run}`);
  if (!RUN_ID.test(c.run)) throw new Fail(`run name ${JSON.stringify(c.run)}: use a-z, 0-9 and -`);
  if (git(c.repo, "check-ignore", "-q", ".bfw/").code !== 0) throw new Fail(".bfw/ isn't ignored by git here: add it to .gitignore first");
  const base = c.flags.base ?? "HEAD";
  if (git(c.repo, "rev-parse", "--verify", "--quiet", `${base}^{commit}`).code !== 0) throw new Fail(`no commit ${base}`);
  // Workers start from the base commit, so setup's files must be in it: uncommitted, the guard
  // rules and the Stop hook never reach a worker. (settings.local.json is the machine's own.)
  if (mustGit(c.repo, "rev-parse", `${base}^{commit}`) === git(c.repo, "rev-parse", "HEAD").out.trim()) {
    // not mustGit: its trim would eat the first entry's leading status space
    const loose = git(c.repo, "status", "--porcelain", "-z", "--untracked-files=all").out.split("\0").map(l => l.slice(3)).filter(f => JUDGED.test(f) && !/settings\.local\.json$/i.test(f));
    if (loose.length > 0) throw new Fail(`commit the setup first: workers start from ${base}, and ${loose.join(", ")} ${loose.length > 1 ? "aren't" : "isn't"} committed`);
  }
  if (readBoard(c.dir) !== undefined) setAside(c);
  notThere(c, `bfw/${c.run}/main`, join(c.dir, "worktrees", INTEGRATION));
  // the base commit goes on the board: a reviewer reads files as they were with git show <base>:<path>
  out(boardOp(c.dir, "init", { ...inputJson(c), base: mustGit(c.repo, "rev-parse", `${base}^{commit}`) }));
  c.dir = realpathSync(c.dir);
  writeFileSync(join(c.dir, "branches.json"), `${JSON.stringify(localBranches(c), null, 2)}\n`);
  const branch = `bfw/${c.run}/main`;
  const path = join(c.dir, "worktrees", INTEGRATION);
  const b = ledger(c, "plan", "branch", "--repo", c.repo, "--name", branch, "--result", "yes");
  mustGit(c.repo, "branch", branch, base);
  ledger(c, "live", b);
  // the files a build needs that git doesn't hold (BRUTE_FORCE_WALL.md's Copy into worktrees)
  // go into the integration worktree too: merges and the gate build there
  const copies = toCopy(c);
  const w = ledger(c, "plan", "worktree", "--repo", c.repo, "--path", path, "--branch", branch, ...(copies.length > 0 ? ["--copied", copies.join(",")] : []));
  mustGit(c.repo, "worktree", "add", "-q", path, branch);
  ledger(c, "live", w);
  copyInto(c, path, copies);
  writeFileSync(join(c.repo, ".bfw", "current"), `${c.run}\n`);
  out(`integration branch ${branch} at ${path}\n`);
  if (signedOut()) out(`${SIGNED_OUT}: no local or runner tasks (their workers or reviewers run with \`claude -p\` here). Cloud tasks work, each in a session you start and attach\n`);
  // installed now, so the lead's own tests and builds there work before the first merge
  const install = needBoard(c).install;
  if (install !== undefined) {
    const r = grouped(install, path, 900_000);
    if (r.status !== 0) {
      process.stderr.write(`the run is set up, but install failed in the integration worktree (${install}): ${tailOf(r)}\nFix it there and commit with driver commit; each merge runs install again before its check\n`);
      return 1;
    }
    out(`installed in the integration worktree (${install})\n`);
  }
  return 0;
}

// A finished run's folder holds its conclusions (SUMMARY.md, the ledger): a new run of the same
// name moves it to <run>.<n> instead of refusing. A run that isn't finished keeps its name.
function setAside(c: Ctx): void {
  const held = readLedger(c).filter(r => r.state !== "released" && r.state !== "gone");
  if (!existsSync(join(c.dir, "SUMMARY.md")) || held.length > 0) throw new Fail(`${c.dir} already has a board, and its run isn't finished${held.length > 0 ? ` (the ledger still holds ${held.map(r => r.id).join(", ")})` : ""}: finish-run it, or pick another name`);
  let n = 1;
  while (existsSync(`${c.dir}.${n}`)) n++;
  renameSync(c.dir, `${c.dir}.${n}`);
  out(`moved the finished run's folder to ${c.dir}.${n}\n`);
}

const SIGNED_OUT = "claude isn't signed in on this machine";

// Whether claude says it is signed out, as in a cloud session that keeps its sign-in from the
// programs it runs: then no `claude -p` or `claude --cloud` started here can work. An older
// claude without the command, or an answer that can't be read, counts as signed in.
function signedOut(): boolean {
  const env: Record<string, string | undefined> = { ...process.env };
  for (const k of PARENT_ENV) delete env[k];
  const r = spawnSync(process.env.BFW_CLAUDE || "claude", ["auth", "status", "--json"], { env, encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "ignore"] });
  try {
    return (JSON.parse(r.stdout ?? "") as { loggedIn?: unknown } | null)?.loggedIn === false;
  } catch {
    return false;
  }
}

function add(c: Ctx): number {
  return out(boardOp(c.dir, "add", inputJson(c)));
}

function start(c: Ctx, pos: string[]): number {
  const board = needBoard(c);
  const t = task(board, pos[0]);
  if (t.backend === "subagent") throw new Fail(`${t.id} is a subagent task: the lead runs it with the Agent tool, not the driver`);
  if (t.state !== "todo") throw new Fail(`${t.id} is ${t.state}, not todo`);
  const why = whyNot(board, t);
  if (why !== undefined) throw new Fail(`${t.id} can't start: ${why}`);
  const branch = `bfw/${c.run}/${t.id}`;
  const path = join(c.dir, "worktrees", t.id);
  const earlier = t.backend === "local" && (t.attempts ?? 0) > 0 ? earlierWork(c, branch, path) : undefined;
  if (earlier === undefined) notThere(c, branch, path);
  if (t.backend === "cloud") return startCloud(c, board, t, branch);
  if (t.backend === "runner") return startRunner(c, board, t, branch);
  if (signedOut()) throw new Fail(`${SIGNED_OUT}, so ${t.id}'s worker can't run here: make it a cloud task, or run \`claude auth login\``);

  // Claim the task first, under the board's lock: of two starts racing for clashing files, one
  // wins here and the other has made nothing yet.
  out(boardOp(c.dir, "move", { id: t.id, to: "running", branch }));
  try {
    return launchTask(c, board, t, branch, path, earlier);
  } catch (err) {
    boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `couldn't start: ${(err as Error).message}` });
    throw err;
  }
}

function launchTask(c: Ctx, board: Board, t: Task, branch: string, path: string, earlier?: { branch: boolean; worktree: boolean }): number {
  if (!earlier?.worktree) {
    const copies = toCopy(c);
    const b = earlier?.branch ? undefined : ledger(c, "plan", "branch", "--repo", c.repo, "--name", branch);
    const w = ledger(c, "plan", "worktree", "--repo", c.repo, "--path", path, "--branch", branch, ...(copies.length > 0 ? ["--copied", copies.join(",")] : []));
    // --track makes bfw/<run>/main the branch's upstream, so `git branch -d` later deletes it
    // once it is merged there, and refuses before. A retried task's branch has it already.
    if (b === undefined) mustGit(c.repo, "worktree", "add", "-q", path, branch);
    else mustGit(c.repo, "worktree", "add", "-q", "--track", "-b", branch, path, `bfw/${c.run}/main`);
    if (b !== undefined) ledger(c, "live", b);
    ledger(c, "live", w);
    copyInto(c, path, copies);
  }
  const updated = earlier?.branch ? upToDate(c, path, branch) : false;
  if (board.install !== undefined) {
    const r = grouped(board.install, path, 900_000);
    if (r.status !== 0) throw new Fail(`install failed (${board.install}): ${tailOf(r)}`);
  }
  // one record purges the folder's Claude data, however many workers used it
  const held = readLedger(c).some(r => r.kind === "claude-data" && r.path === path && OPEN(r));
  const data = held ? undefined : ledger(c, "plan", "claude-data", "--path", path);

  let brief = briefFor(board, t, branch, BRIEF, workingHere(c));
  if (earlier?.branch)
    brief +=
      `\n## Earlier work on this task\n\nAn earlier worker on this task stopped.${t.reason ? ` The reason recorded: ${t.reason}` : ""}\n\nIts commits are on this branch ` +
      `(\`git log --oneline bfw/${board.run}/main..HEAD\`), and anything it left uncommitted is still in this worktree. ` +
      `Read them first: keep what is right, fix what isn't, and finish the task. The done check decides.\n` +
      (updated ? `\nThe branch was brought up to date with bfw/${board.run}/main, which moved on since it was cut: rebased onto it, with whatever the last worker left uncommitted in a commit of its own ("bfw: what the last worker left uncommitted").\n` : "");
  if (t.note) brief += `\n## A note from the lead\n\nThe lead's note: ${t.note}\n`;
  mkdirSync(join(c.dir, "briefs"), { recursive: true });
  writeFileSync(join(c.dir, "briefs", `${t.id}.md`), brief);
  const pid = launch(c, t, path, [], brief, 0);
  if (data !== undefined) ledger(c, "live", data);
  boardOp(c.dir, "worker", { id: t.id, worker: pid });
  return out(`${t.id}: worker ${pid} on ${branch}\n`);
}

// A retried task's branch, rebased onto the integration branch when that moved on since the
// branch was cut: a fix the lead landed there reaches the next worker. What the last worker left
// uncommitted goes into a commit first, so nothing rides in the shared stash. A conflict aborts the
// rebase (that commit stays) and fails the start. Returns whether it rebased.
function upToDate(c: Ctx, path: string, branch: string): boolean {
  const main = `bfw/${c.run}/main`;
  if (git(path, "merge-base", "--is-ancestor", main, "HEAD").code === 0) return false;
  mustGit(path, "add", "-A");
  if (git(path, "diff", "--cached", "--quiet").code !== 0) mustGit(path, "commit", "-q", "--no-verify", "-m", "bfw: what the last worker left uncommitted");
  const r = git(path, "rebase", "-q", main);
  if (r.code === 0) return true;
  const files = git(path, "diff", "--name-only", "--diff-filter=U").out.trim().split("\n").filter(Boolean);
  git(path, "rebase", "--abort");
  throw new Fail(`couldn't bring ${branch} up to date with ${main}: a conflict in ${files.join(", ") || "the rebase"}. Do it yourself and resolve the task, or drop it and add a new one`);
}

function fix(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.state !== "review") throw new Fail(`${t.id} is ${t.state}; only a task in review gets a fix round`);
  if (t.rounds >= 1) throw new Fail(`${t.id} already had its fix round`);
  const findings = input(c).trim();
  if (findings === "") throw new Fail("put the findings to fix on stdin or in --in <file>");
  if (t.backend === "cloud") return fixCloud(c, t, findings);
  if (t.backend === "runner") return fixRunner(c, t, findings);
  return fixLocal(c, t, findings);
}

function fixLocal(c: Ctx, t: Task, findings: string): number {
  const session = sessionOf(streamFile(c, t, 0));
  if (session === undefined) throw new Fail(`no session id in ${t.id}'s worker stream, so it can't be resumed`);
  const prompt = `The lead's review of your work found the problems below. Fix them in this worktree, run the done check and scripts/check.sh again, commit, and end with a new bfw-report block.\n\n${findings}`;
  out(boardOp(c.dir, "move", { id: t.id, to: "running" }));
  const pid = launch(c, t, join(c.dir, "worktrees", t.id), ["--resume", session], prompt, 1);
  boardOp(c.dir, "worker", { id: t.id, worker: pid });
  return out(`${t.id}: fix round, worker ${pid}\n`);
}

// A cloud task's fix round: the findings go into its own session.
function fixCloud(c: Ctx, t: Task, findings: string): number {
  return tellCloud(c, t, "fix", findings);
}

// The lead's answer to a cloud worker that reported blocked (a file it needs, a question): its
// session goes on where it stopped, and no fix round is spent.
function answer(c: Ctx, pos: string[]): number {
  const board = needBoard(c);
  const t = task(board, pos[0]);
  if (t.backend !== "cloud") throw new Fail(`${t.id} is a ${t.backend} task: retry it with --note instead`);
  if (t.state !== "blocked") throw new Fail(`${t.id} is ${t.state}; only a blocked task is answered`);
  const text = input(c).trim();
  if (text === "") throw new Fail("put your answer on stdin or in --in <file>");
  const why = whyNot(board, t);
  if (why !== undefined) throw new Fail(`${t.id} can't go on: ${why}`);
  return tellCloud(c, t, "answer", text);
}

// Sends a cloud task's session a message and sets the task running (`claude -p … --cloud <id>`,
// which needs no terminal; by hand where claude can't). The branch's tip now is the report the
// message answers; poll waits for a new one on top of it, and fails the task if the branch no
// longer holds it.
function tellCloud(c: Ctx, t: Task, kind: "fix" | "answer", text: string): number {
  if (!t.worker) throw new Fail(`${t.id} has no cloud session attached`);
  const sec = Number(process.env.BFW_SEND_TIMEOUT_SEC || 120);
  if (!Number.isFinite(sec) || sec <= 0) throw new Fail(`BFW_SEND_TIMEOUT_SEC must be a positive number of seconds, not ${process.env.BFW_SEND_TIMEOUT_SEC}`);
  // a second one while this one sends would send the message again: only one holds the lock
  mkdirSync(join(c.dir, "briefs"), { recursive: true });
  const lock = join(c.dir, "briefs", `${t.id}.fix-lock`);
  try {
    closeSync(openSync(lock, "wx"));
  } catch {
    throw new Fail(`a message for ${t.id} is being sent already (${lock}; delete it if no driver is running)`);
  }
  try {
    return sendCloud(c, task(needBoard(c), t.id), kind, text, sec * 1000);
  } finally {
    rmSync(lock, { force: true });
  }
}

function sendCloud(c: Ctx, t: Task, kind: "fix" | "answer", text: string, limit: number): number {
  // read again under the lock: another message may have gone out while this one waited
  if (!t.worker || (kind === "fix" ? t.state !== "review" || t.rounds >= 1 : t.state !== "blocked")) throw new Fail(`${t.id} is ${t.state} with ${t.rounds} fix rounds; its message went out already`);
  const branch = t.branch ?? `bfw/${c.run}/${t.id}`;
  const f = git(c.repo, "fetch", "-q", "origin", `+refs/heads/${branch}:${FETCHED}`);
  if (f.code !== 0) throw new Fail(`couldn't fetch ${branch}: ${f.err.trim().split("\n")[0]}`);
  const base = mustGit(c.repo, "rev-parse", FETCHED);
  const prompt =
    (kind === "fix"
      ? `bfw: the lead's review of your task ${t.id} found the problems below. Fix them on ${branch}: fetch it, commit the fixes on top of your report commit, `
      : `bfw: the lead's answer on your blocked task ${t.id} is below. Go on with the task on ${branch}: fetch it, commit on top of your report commit, change only ${t.files.join(", ")}, `) +
    `run the done check (${t.done_check}) and scripts/check.sh, then end with a new empty report commit (git commit --allow-empty) whose message holds a new bfw-report block, and push. ` +
    `Never force-push or rewrite the branch.\n\n${text}`;
  const session = t.worker;
  const what = kind === "fix" ? "fix round" : "answer";
  const byHand = c.flags["by-hand"] !== undefined || signedOut();
  if (!byHand) {
    const env: Record<string, string | undefined> = { ...process.env };
    for (const k of PARENT_ENV) delete env[k];
    const r = spawnSync(process.env.BFW_CLAUDE || "claude", ["-p", prompt, "--cloud", session], { cwd: c.repo, env, encoding: "utf8", timeout: limit, killSignal: "SIGKILL" });
    // one that hangs may have sent the message already: it counts as sent, so it never goes twice
    const hung = r.signal === "SIGKILL" || (r.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT";
    if (!hung && (r.error || r.status !== 0)) throw new Fail(`couldn't send the ${what} to ${session}: ${(r.stderr || r.error?.message || `exit ${r.status}`).trim().split("\n")[0]}. Send it yourself with --by-hand`);
    if (hung) process.stderr.write(`${t.id}: claude didn't exit after ${limit / 1000} s, so the ${what} may not have reached ${session}; if no new report comes, look at the session\n`);
  }
  writeFileSync(baseFileOf(c, t), `${base}\n`);
  out(boardOp(c.dir, "move", { id: t.id, to: "running", worker: session }));
  if (!byHand) return out(`${t.id}: ${what} sent to ${session}\n`);
  // recorded before it is sent, so a quick worker's new report is never taken for the old one
  const file = join(c.dir, "briefs", `${t.id}.message.md`);
  writeFileSync(file, `${prompt}\n`);
  return out(`${t.id}: running again. Now send its session ${session} the text in ${file}, whole, as one message (https://claude.ai/code/${session})\n`);
}

// The report commit the lead has read last on a cloud or runner task's branch: only one on top
// of it is news.
function baseFileOf(c: Ctx, t: Task): string {
  return join(c.dir, "briefs", `${t.id}.fix-base`);
}

// What the cloud sessions have cost, which no report or CLI says: the lead reads each session's
// own figure (get_session's usage.cost_usd) and records it here, its own under "lead".
function cost(c: Ctx, pos: string[]): number {
  if (pos.length === 0) throw new Fail("cost needs <task>=<usd>, one or more; lead=<usd> for your own");
  const board = needBoard(c);
  const set = pos.map(p => {
    const m = /^([a-z0-9-]+)=\$?(unknown|\d+(?:\.\d+)?)$/.exec(p);
    if (m === null) throw new Fail(`${JSON.stringify(p)}: use <task>=<usd>, such as ${board.tasks[0]?.id ?? "a"}=1.64, or <task>=unknown`);
    const [id, usd] = [m[1]!, m[2] === "unknown" ? null : Number(m[2])];
    if (id === "lead" ? usd === null : task(board, id).backend !== "cloud") throw new Fail(id === "lead" ? "lead=unknown says nothing: leave it out" : `${id} is a ${task(board, id).backend} task: the driver counts its cost itself`);
    return { id, usd };
  });
  for (const { id, usd } of set) out(id === "lead" ? boardOp(c.dir, "lead", { usd }) : boardOp(c.dir, "cost", { id, total_usd: usd }));
  return 0;
}

// Starts `claude -p` for a task in its worktree, detached, its stream in workers/; records the
// process in the ledger; returns its pid.
function launch(c: Ctx, t: Task, cwd: string, extra: string[], prompt: string, round: number): string {
  mkdirSync(join(c.dir, "workers"), { recursive: true });
  const stdout = openSync(streamFile(c, t, round), "a");
  const stderr = openSync(join(c.dir, "workers", `${t.id}.err`), "a");
  const args = ["-p", ...extra, "--model", t.model, "--output-format", "stream-json", "--verbose", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', "--tools", TOOLS, "--permission-mode", "acceptEdits", "--allowedTools", TOOLS];
  if (t.budget_usd !== undefined) args.push("--max-budget-usd", String(t.budget_usd));
  args.push("--", prompt);
  // BFW_DONE_CHECK is for the Stop hook: in a worker it runs this, not all of check.sh
  const env: Record<string, string | undefined> = { ...process.env, BFW_RUN: c.run, BFW_TASK: t.id, BFW_DONE_CHECK: t.done_check, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" };
  for (const k of PARENT_ENV) delete env[k];
  // Detached, with stdin closed: the worker outlives this command, and a headless run waits on
  // an open stdin.
  const child = spawn(process.env.BFW_CLAUDE || "claude", args, { cwd, detached: true, stdio: ["ignore", stdout, stderr], env });
  closeSync(stdout);
  closeSync(stderr);
  if (child.pid === undefined) throw new Fail(`couldn't start ${process.env.BFW_CLAUDE || "claude"}; ${t.id}'s worktree is in the ledger for cleanup`);
  child.unref();
  // Its pid only exists now, so the process is recorded right after it starts.
  // detached makes it a process-group leader, so stopping it stops what it started too.
  const p = ledger(c, "plan", "process", "--pid", String(child.pid), "--task", t.id, "--group", "1");
  // A quick worker can be done already: then there is nothing to stop, and poll reads its result.
  if (runLedger(c, "live", p).code !== 0) ledger(c, "released", p);
  return String(child.pid);
}

// Each round of each worker has its own stream, so a poll never reads an earlier one's result.
function streamFile(c: Ctx, t: Task, round: number): string {
  const name = (t.attempts ?? 0) > 0 ? `${t.id}.a${t.attempts}` : t.id;
  return join(c.dir, "workers", round === 0 ? `${name}.jsonl` : `${name}.r${round}.jsonl`);
}

function sessionOf(file: string): string | undefined {
  if (!existsSync(file)) return undefined;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    try {
      const e = JSON.parse(line);
      if (typeof e?.session_id === "string") return e.session_id;
    } catch {
      // not a JSON line
    }
  }
  return undefined;
}

function poll(c: Ctx): number {
  return out(pollOnce(c).join(""));
}

function wait(c: Ctx): number {
  const limit = Number(c.flags["timeout-sec"] ?? 600);
  if (!Number.isFinite(limit) || limit <= 0) throw new Fail("--timeout-sec must be a number of seconds");
  const until = Date.now() + limit * 1000;
  // A local worker is a file to read; a cloud one is a fetch from origin, so it is asked less often.
  const cloudEvery = Number(process.env.BFW_CLOUD_POLL_SEC ?? 30) * 1000;
  let cloudAt = 0;
  for (;;) {
    const cloud = Date.now() >= cloudAt;
    if (cloud) cloudAt = Date.now() + cloudEvery;
    const changed = pollOnce(c, cloud ? "all" : "none");
    if (changed.length > 0) return out(changed.join(""));
    const running = needBoard(c).tasks.filter(t => t.state === "running" && t.backend !== "subagent");
    if (running.length === 0) return out("nothing running\n");
    if (Date.now() > until) return out(`still running after ${limit} s: ${running.map(t => t.id).join(", ")}\n`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
}

// Reads every finished worker into the board; returns a line per task it moved. Those on origin
// (cloud and runner tasks) are a fetch each: remote says which to ask this time.
function pollOnce(c: Ctx, remote: "all" | "runner" | "none" = "all"): string[] {
  const moved: string[] = [];
  for (const t of needBoard(c).tasks) {
    if (t.state === "blocked" && t.backend === "cloud" && remote === "all") {
      const line = pollBlocked(c, t);
      if (line !== undefined) moved.push(line);
    }
    if (t.state !== "running") continue;
    if (t.backend === "cloud" || t.backend === "runner") {
      if (remote === "none" || (remote === "runner" && t.backend !== "runner")) continue;
      const line = pollCloud(c, t);
      if (line !== undefined) moved.push(line);
      continue;
    }
    if (t.backend !== "local") continue;
    if (!t.worker) {
      // Claimed by a start (or fix) that died before its worker began: nothing will ever report.
      const grace = Number(process.env.BFW_CLAIM_GRACE_MS ?? 60_000);
      const since = Date.parse(t.started_at ?? "");
      if (Number.isFinite(since) && Date.now() - since >= grace) {
        moved.push(boardOp(c.dir, "move", { id: t.id, to: "failed", reason: "the driver stopped before its worker started; its worktree, if any, is in the ledger for cleanup" }));
      }
      continue;
    }
    const result = resultOf(streamFile(c, t, t.rounds));
    if (result !== undefined) {
      if (typeof result.total_cost_usd === "number") boardOp(c.dir, "cost", { id: t.id, usd: result.total_cost_usd });
      moved.push(boardOp(c.dir, "report", { id: t.id, text: typeof result.result === "string" ? result.result : "" }));
    } else if (!alive(Number(t.worker))) {
      moved.push(boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `worker exited without a result (see workers/${t.id}.err)` }));
    }
  }
  return moved;
}

// ---------- the pull loop ----------
// Workers pull work: whenever a slot is free, the next task the board allows starts. A finished
// task gets a fresh Haiku reviewer that can run it but not change it; what passes merges (merge's own checks
// still decide) and is released at once, so nothing a done task used lingers. The lead is woken
// (the command exits) only when it is needed: a task blocked, failed or split, nothing left that
// can start, or the timeout. Workers keep running while the lead looks; the next run reads them.

const REVIEW_MODEL = "haiku";
// it builds and runs the change in a throwaway checkout of its own, so nothing it does there
// reaches what merges; its shell is sandboxed like any session in the repo
const REVIEW_TOOLS = "Read,Grep,Glob,Bash";
const REVIEW_DENIED = "Bash(git push *),Bash(gh *)";
const REVIEW_USD = 2; // a stop for one that loops; a normal review costs cents
const LEAD = new Set(["blocked", "failed", "split"]);
// the backends run drives end to end: workers it starts here, and runners' workers on theirs
const DRIVEN = new Set(["local", "runner"]);

async function run(c: Ctx): Promise<number> {
  const limit = c.flags["timeout-sec"] === undefined ? Infinity : Number(c.flags["timeout-sec"]);
  if (!(limit > 0)) throw new Fail("--timeout-sec must be a number of seconds");
  // a wait of NaN would never end
  const every = Number(process.env.BFW_RUN_POLL_MS) > 0 ? Number(process.env.BFW_RUN_POLL_MS) : 2000;
  const board = needBoard(c);
  const wake = c.flags.wake === undefined ? [] : ids(c.flags.wake, "--wake").map(id => task(board, id));
  for (const t of wake) if (t.state === "merged") throw new Fail(`${t.id} is merged already: there is nothing to wake you for`);
  if (needBoard(c).tasks.some(t => DRIVEN.has(t.backend) && t.state !== "merged") && signedOut()) throw new Fail(`${SIGNED_OUT}, and run starts its workers and reviewers with \`claude -p\`: make the tasks cloud tasks, which you start and attach yourself, or run \`claude auth login\``);
  const lock = claimRun(c);
  try {
    if (existsSync(join(c.dir, SYNC_OPEN))) throw new Fail("a sync waits in the integration worktree: finish it (sync continue) or take it out (sync abort) first");
    return await loop(c, Date.now() + limit * 1000, every, new Set(wake.map(t => t.id)));
  } finally {
    unclaimRun(lock);
  }
}

// One run at a time: two would start the same task. A claim whose process is gone is taken over.
function claimRun(c: Ctx): string {
  const lock = join(c.dir, "run.pid");
  try {
    writeFileSync(lock, `${process.pid}\n`, { flag: "wx" });
  } catch {
    const pid = Number(readFileSync(lock, "utf8").trim());
    if (pid > 0 && alive(pid)) throw new Fail(`run is already running for ${c.run} (pid ${pid})`);
    writeFileSync(lock, `${process.pid}\n`);
  }
  return lock;
}

function unclaimRun(lock: string): void {
  if (existsSync(lock) && readFileSync(lock, "utf8").trim() === String(process.pid)) rmSync(lock);
}

// A list of ids given as one argument, such as "a,b".
function ids(list: string, what: string): string[] {
  const xs = list.split(",").map(x => x.trim());
  if (xs.includes("")) throw new Fail(`${what} ${JSON.stringify(list)}: give ids separated by commas`);
  return [...new Set(xs)];
}

function startReady(c: Ctx): void {
  for (const t of needBoard(c).tasks) {
    if (t.state !== "todo" || !DRIVEN.has(t.backend) || whyNot(needBoard(c), t) !== undefined) continue;
    if (t.backend === "runner" && freeRunner(c) === undefined) continue;
    try {
      start(c, [t.id]);
    } catch (err) {
      out(`${t.id}: couldn't start: ${(err as Error).message}\n`);
    }
  }
}

async function loop(c: Ctx, until: number, every: number, wake: Set<string>): Promise<number> {
  const first = needBoard(c);
  if (first.tasks.length === 0) return out("nothing to do: the board has no tasks\n");
  // what the lead already knows about doesn't wake it again
  const known = new Set(first.tasks.filter(t => LEAD.has(t.state)).map(t => t.id));
  // a runner task's report is a fetch from origin, so it is asked for less often
  const remoteEvery = Number(process.env.BFW_CLOUD_POLL_SEC ?? 30) * 1000;
  let remoteAt = 0;
  for (;;) {
    const due = Date.now() >= remoteAt;
    if (due) remoteAt = Date.now() + remoteEvery;
    for (const line of pollOnce(c, due ? "runner" : "none")) out(line);
    for (const id of needBoard(c).tasks.filter(t => t.state === "review" && DRIVEN.has(t.backend)).map(t => t.id)) {
      review(c, task(needBoard(c), id));
      // a merge takes minutes: hand out what it freed, and start reviews of what came in meanwhile,
      // before the next one
      if (task(needBoard(c), id).state !== "review") {
        startReady(c);
        for (const line of pollOnce(c, "runner")) out(line);
      }
    }
    // merges the lead asked for with remerge: done here, so that one never meets another merge in
    // the integration worktree
    for (const t of needBoard(c).tasks) {
      const ask = join(c.dir, "workers", `${t.id}.again`);
      if (!existsSync(ask)) continue;
      rmSync(ask);
      if (t.state !== "blocked" || t.blocked_at !== "merge") continue;
      known.delete(t.id);
      if (merge(c, [t.id]) === 0) finish(c, [t.id]);
    }
    // a sync asked for while this works, for the same reason
    const ask = join(c.dir, SYNC_ASK);
    if (existsSync(ask)) {
      const from = readFileSync(ask, "utf8").trim();
      rmSync(ask);
      let code = 1;
      try {
        code = syncFrom(c, from === "" ? undefined : from, false);
      } catch (err) {
        process.stderr.write(`${(err as Error).message}\n`);
      }
      if (code !== 0) return out("needs the lead: the sync you asked for didn't go in (above)\n"), 2;
    }
    startReady(c);
    const b = needBoard(c);
    // A task that needs the lead waits while others still work: each wake costs a lead turn, so
    // the lead gets them together, once nothing else can move.
    const lead = b.tasks.filter(t => LEAD.has(t.state) && !known.has(t.id));
    if (b.tasks.every(t => t.state === "merged")) return out(`all ${b.tasks.length} tasks merged\n`);
    const woke = b.tasks.filter(t => wake.has(t.id) && (t.state === "merged" || (LEAD.has(t.state) && !known.has(t.id))));
    if (woke.length > 0) return stopFor(b, "you asked to be woken for this; the rest goes on, so run again", woke);
    const active = b.tasks.filter(t => (t.state === "running" || t.state === "review") && DRIVEN.has(t.backend));
    if (active.length === 0) return lead.length > 0 ? stopFor(b, "needs the lead", lead) : stopFor(b, "nothing more can start without the lead", b.tasks.filter(t => t.state !== "merged"));
    if (Date.now() > until) return stopFor(b, "still working at the timeout", [...lead, ...active]);
    // a real wait, not a blocking one: Node reaps the workers and reviewers this process started
    // only while its event loop runs, and an unreaped one that exited still looks alive
    await new Promise(r => setTimeout(r, every));
  }
}

function stopFor(b: Board, why: string, tasks: Task[]): number {
  const line = (t: Task) => {
    if (t.state === "todo") return `${t.id}: ${DRIVEN.has(t.backend) ? `todo, ${whyNot(b, t) ?? (t.backend === "runner" ? "waiting for a runner (driver runners start, if none are)" : "ready")}` : `a ${t.backend} task: start it yourself`}`;
    return `${t.id}: ${t.state}${t.reason ? `: ${t.reason}` : ""}`;
  };
  out(`${why}:\n${tasks.map(t => `  ${line(t)}\n`).join("")}`);
  return 2;
}

// Asks run to try a merge again that was blocked at the merge: while run works, a merge of the
// lead's own could meet one of its merges in the integration worktree.
function remerge(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.state !== "blocked" || t.blocked_at !== "merge") throw new Fail(`${t.id} is ${t.state}${t.state === "blocked" ? ", but not at its merge: retry it instead" : "; only a task blocked at its merge is merged again"}`);
  mkdirSync(join(c.dir, "workers"), { recursive: true });
  writeFileSync(join(c.dir, "workers", `${t.id}.again`), "");
  return out(`${t.id}: run merges it again on its next pass (or when you start run)\n`);
}

// A review that was cut off before its verdict, back in the queue for a fresh reviewer.
function rereview(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.state !== "blocked") throw new Fail(`${t.id} is ${t.state}; only a blocked task's review is run again`);
  const name = (t.attempts ?? 0) > 0 ? `${t.id}.a${t.attempts}` : t.id;
  const at = join(c.dir, "workers", `${name}.review${t.rounds}`);
  if (existsSync(`${at}.pid`) && alive(Number(readFileSync(`${at}.pid`, "utf8")))) throw new Fail(`${t.id}: its reviewer is still running`);
  for (const ext of ["jsonl", "pid"]) if (existsSync(`${at}.${ext}`)) renameSync(`${at}.${ext}`, `${at}.cut-off.${ext}`);
  return out(boardOp(c.dir, "move", { id: t.id, to: "review", verified_sha: t.verified_sha }));
}

// One step for a task in review: start its reviewer, wait on it, or act on its verdict.
function review(c: Ctx, t: Task): void {
  const name = (t.attempts ?? 0) > 0 ? `${t.id}.a${t.attempts}` : t.id;
  const stream = join(c.dir, "workers", `${name}.review${t.rounds}.jsonl`);
  const pidFile = join(c.dir, "workers", `${name}.review${t.rounds}.pid`);
  const block = (reason: string) => out(boardOp(c.dir, "move", { id: t.id, to: "blocked", reason }));
  let result = resultOf(stream);
  if (result === undefined) {
    if (!existsSync(pidFile)) {
      if (t.backend === "runner") {
        const why = reviewTree(c, t);
        if (why !== undefined) return void block(`review: ${why}`);
      }
      return launchReviewer(c, t, stream, pidFile);
    }
    if (alive(Number(readFileSync(pidFile, "utf8")))) return;
    // it may have written its result as it exited
    result = resultOf(stream);
    if (result === undefined) endReview(c, t, pidFile);
    if (result === undefined) return void block(`review: the reviewer exited without a verdict (see workers/${t.id}.err)`);
  }
  if (typeof result.total_cost_usd === "number") boardOp(c.dir, "cost", { id: t.id, usd: result.total_cost_usd, kind: "review" });
  endReview(c, t, pidFile);
  const verdict = verdictOf(typeof result.result === "string" ? result.result : "");
  // it hit its budget or an error before it answered: rereview may run it again
  if (verdict === undefined && typeof result.subtype === "string" && result.subtype.startsWith("error")) return void block(`review: the reviewer exited without a verdict (${result.subtype === "error_max_budget_usd" ? `it reached its $${REVIEW_USD} limit` : result.subtype})`);
  if (verdict === undefined) return void block("review: no bfw-review verdict in the reviewer's answer");
  if (verdict.pass) {
    if (merge(c, [t.id]) === 0) finish(c, [t.id]);
    return;
  }
  const findings = verdict.findings.map(f => `- ${f}`).join("\n");
  if (t.rounds >= 1) return void block(`review after the fix round: ${verdict.findings.join("; ")}`);
  try {
    if (t.backend === "runner") fixRunner(c, t, findings);
    else fixLocal(c, t, findings);
  } catch (err) {
    // left in review, the next pass would read this verdict, and count its cost, again
    block(`review found problems, and the fix round couldn't start (${(err as Error).message}): ${verdict.findings.join("; ")}`);
  }
}

function verdictOf(text: string): { pass: boolean; findings: string[] } | undefined {
  const blocks = [...text.matchAll(/```bfw-review[ \t]*\r?\n([\s\S]*?)\r?\n```/g)];
  const last = blocks.at(-1)?.[1];
  if (last === undefined) return undefined;
  try {
    const v = JSON.parse(last) as { verdict?: unknown; findings?: unknown };
    // a finding is text, or an object such as {where, why}
    const findings = (Array.isArray(v.findings) ? v.findings : []).map(findingText).filter(f => f !== "");
    if (v.verdict === "pass") return { pass: true, findings };
    if (v.verdict === "fix" && findings.length > 0) return { pass: false, findings };
  } catch {
    // not JSON
  }
  return undefined;
}

function findingText(f: unknown): string {
  if (typeof f === "string") return f.trim();
  if (typeof f !== "object" || f === null) return "";
  const o = f as Record<string, unknown>;
  if (typeof o.where === "string" && typeof o.why === "string") return `${o.where}: ${o.why}`.trim();
  return JSON.stringify(f);
}

// What a reviewer left goes with its verdict: servers it started, then its checkout.
function endReview(c: Ctx, t: Task, pidFile: string): void {
  const pid = existsSync(pidFile) ? readFileSync(pidFile, "utf8").trim() : "";
  const ids = taskRecords(c, t).filter(r => r.kind === "process" && r.pid === pid).map(r => r.id);
  if (ids.length > 0) runLedger(c, "cleanup", "--apply", "--id", ids.join(","));
  const path = join(c.dir, "scratch", `review-${t.id}`);
  if (existsSync(path)) removeScratch(c, path);
}

// A checkout of the commit under review for its reviewer to build and try, under the run's
// scratch folder: the task's own worktree must stay as the worker left it. Returns its folder,
// and why its dependencies aren't there if installing them failed.
function reviewCheckout(c: Ctx, t: Task, head: string): { path: string; problem?: string } {
  const path = join(c.dir, "scratch", `review-${t.id}`);
  if (existsSync(path)) removeScratch(c, path);
  mkdirSync(dirname(path), { recursive: true });
  git(c.repo, "worktree", "prune"); // a reviewer may have moved or deleted its last checkout itself
  mustGit(c.repo, "worktree", "add", "-q", "--detach", path, head);
  copyInto(c, path, toCopy(c));
  const install = needBoard(c).install;
  if (install === undefined) return { path };
  const r = grouped(install, path, 900_000);
  return r.status === 0 ? { path } : { path, problem: `installing the dependencies failed (${install}): ${tailOf(r)}` };
}

// A cloud task's review, for a reviewer the lead spawns: the same checkout and prompt as run's.
function reviewByHand(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.backend !== "cloud") throw new Fail(`${t.id} is a ${t.backend} task: ${DRIVEN.has(t.backend) ? "run reviews it" : "it has nothing to merge"}`);
  if (t.state !== "review") throw new Fail(`${t.id} is ${t.state}; only a task in review is reviewed`);
  const head = cloudTip(c, t, t.branch ?? `bfw/${c.run}/${t.id}`);
  if (typeof head !== "string") throw new Fail(head.why);
  const at = reviewCheckout(c, t, head);
  mkdirSync(join(c.dir, "workers"), { recursive: true });
  const file = join(c.dir, "workers", `${t.id}.review${t.rounds}.prompt.md`);
  writeFileSync(file, reviewPrompt(c, t, at));
  return out(`${t.id}: checkout of ${head.slice(0, 12)} at ${at.path}${at.problem === undefined ? "" : ` (${at.problem})`}\nSpawn a fresh Haiku Agent described "review ${t.id}" with this prompt:\n  Read ${file} and do what it says. Work in ${at.path} and change nothing outside it.\nIts verdict decides: driver merge ${t.id}, or driver fix ${t.id} --in <its findings>\n`);
}

// What a reviewer gets: the brief, REVIEW.md from the integration branch (a worker can't have
// changed it) and the task's diff.
function reviewPrompt(c: Ctx, t: Task, at: { path: string; problem?: string }): string {
  const board = needBoard(c);
  const into = join(c.dir, "worktrees", INTEGRATION);
  const brief = join(c.dir, "briefs", `${t.id}.md`);
  const checklist = join(into, "REVIEW.md");
  const head = t.verified_sha ?? "HEAD";
  const base = git(c.repo, "merge-base", `bfw/${c.run}/main`, head).out.trim();
  // lockfiles are long and say little to a reviewer: they're named, not shown
  const locks = base === "" ? [] : git(c.repo, "diff", "--name-only", "-z", base, head).out.split("\0").filter(f => LOCKFILE.test(f));
  let diff = base === "" ? "(no common history with the integration branch)" : git(c.repo, "diff", base, head, "--", ".", ...locks.map(f => `:(exclude,literal)${f}`)).out;
  if (locks.length > 0) diff = `${diff}\n# Lockfiles left out of this diff: ${locks.join(", ")}. Don't read them.\n`;
  if (diff.length > 150_000) diff = `${diff.slice(0, 150_000)}\n… (cut: read the rest of the change in the files)`;
  return [
    `You review task ${t.id} of a brute-force-wall run before it merges. ${at.path} is a throwaway checkout of the change, only for this review: build it, run it, and write what test files or scripts you need there. Nothing you change in it is kept, so don't fix the code, commit or push. Read the diff below first, then the files where it isn't enough, then try the change.`,
    ...(at.problem === undefined ? [] : ["", `In this checkout ${at.problem}. Get past that if you can; otherwise judge by reading.`]),
    ...(board.base ? ["", `The run started from ${board.base}. To see a file as it was before the run (the code a port replaces, say), run \`git show ${board.base}:<path>\`; \`git log\` shows the history.`] : []),
    "",
    `Fail it only for a real problem you can point to: the task isn't done as its brief says, a bug, a check or test made to pass without doing the work, a change outside the task's files (${t.files.join(", ")}), content, data or test fixtures changed to make a check pass instead of the code that should produce them (whatever reason the change gives), or anything the checklist names. Style alone is not a failure.`,
    "",
    "## The task's brief",
    "",
    existsSync(brief) ? readFileSync(brief, "utf8") : `${t.title}\n\n${t.brief === undefined ? "" : `${t.brief.trim()}\n\n`}Done check: ${t.done_check}`,
    "",
    "## The worker's report",
    "",
    `${t.rounds > 0 ? "Its latest one, after a fix round. \`git log\` also shows its earlier report: that one is out of date, so don't judge the change by it.\n\n" : ""}${(t.summary ?? "").trim() || "(no summary)"}${(t.checks ?? []).map(x => `\n- ${x}`).join("")}`,
    "",
    "It is the worker's claim, not proof: check it against the change. Try the cases it doesn't mention: edge inputs, empty and wrong ones, and what the task could have broken nearby. When a finding depends on what the code does when it runs, show it failing: the command or input, what came out and what should have. If you can't make it fail, leave it out. Where something can't run here, name the input and the lines that lead to the wrong result instead. Stop what you started before you answer.",
    "",
    "## The review checklist (REVIEW.md)",
    "",
    existsSync(checklist) ? readFileSync(checklist, "utf8") : "(none)",
    "",
    "## The change",
    "",
    "```diff",
    diff,
    "```",
    "",
    "End with exactly one block like this, and nothing after it:",
    "",
    "```bfw-review",
    '{"verdict": "pass", "findings": []}',
    "```",
    "",
    'or `"verdict": "fix"` with findings, each one problem: where it is (file:line), why it is wrong, and the input or command that shows it.',
  ].join("\n");
}

// A fresh Haiku reviewer in its own checkout of the change.
function launchReviewer(c: Ctx, t: Task, stream: string, pidFile: string): void {
  const at = reviewCheckout(c, t, t.verified_sha ?? "HEAD");
  const prompt = reviewPrompt(c, t, at);
  mkdirSync(join(c.dir, "workers"), { recursive: true });
  // kept beside its log, which doesn't record it, so the review can be checked later
  const promptFile = stream.replace(/\.jsonl$/, ".prompt.md");
  writeFileSync(promptFile, prompt);
  // on stdin, not as an argument: Linux refuses one argument over 128 KiB
  const stdin = openSync(promptFile, "r");
  const stdout = openSync(stream, "a");
  const stderr = openSync(join(c.dir, "workers", `${t.id}.err`), "a");
  const args = ["-p", "--model", REVIEW_MODEL, "--output-format", "stream-json", "--verbose", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', "--tools", REVIEW_TOOLS, "--allowedTools", REVIEW_TOOLS, "--disallowedTools", REVIEW_DENIED, "--max-budget-usd", String(REVIEW_USD)];
  const env: Record<string, string | undefined> = { ...process.env, BFW_RUN: c.run, BFW_REVIEW: t.id, BFW_TASK: t.id, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" };
  // BFW_TASK with no done check: the repo's Stop hook lets it answer instead of running check.sh
  for (const k of [...PARENT_ENV, "BFW_DONE_CHECK"]) delete env[k];
  const child = spawn(process.env.BFW_CLAUDE || "claude", args, { cwd: at.path, detached: true, stdio: [stdin, stdout, stderr], env });
  closeSync(stdin);
  closeSync(stdout);
  closeSync(stderr);
  if (child.pid === undefined) throw new Fail(`couldn't start ${t.id}'s reviewer`);
  child.unref();
  writeFileSync(pidFile, `${child.pid}\n`);
  const p = ledger(c, "plan", "process", "--pid", String(child.pid), "--task", t.id, "--group", "1");
  if (runLedger(c, "live", p).code !== 0) ledger(c, "released", p);
  out(`${t.id}: reviewer ${child.pid}\n`);
}

// A done check without the leading commands it shares with another one that has just passed on the
// same tree. Only plain commands joined by && are left out: one that sets up the shell for the
// next (cd, export, an assignment), or holds quotes or other shell syntax, stays.
function withoutShared(check: string, passed: string): string {
  const mine = check.split(" && ");
  const theirs = passed.split(" && ");
  let n = 0;
  while (n < mine.length - 1 && n < theirs.length - 1 && mine[n] === theirs[n] && /^[\w./-]+( [\w./:=@%+,-]+)*$/.test(mine[n]!) && !/^(cd|export|set|source|\.|umask|alias|unset|ulimit|exec)( |$)/.test(mine[n]!)) n++;
  return mine.slice(n).join(" && ");
}

// The merge now in the integration worktree: its task, its commit and the driver doing it. A
// driver that is killed halfway (a shell's time limit) leaves this behind, and the next one
// knows the worktree was clean before and can put it back.
type Merging = { task: string; head: string; before?: string; pid: number };
const mergingFile = (c: Ctx) => join(c.dir, "merging.json");

function readMerging(c: Ctx): Merging | undefined {
  return existsSync(mergingFile(c)) ? (JSON.parse(readFileSync(mergingFile(c), "utf8")) as Merging) : undefined;
}

// Undoes a merge whose driver was killed. Nothing is deleted: what isn't the merge's own goes to
// .bfw/<run>/leftovers/<task>/.
function recoverMerge(c: Ctx): void {
  const m = readMerging(c);
  if (m === undefined) return;
  if (m.pid !== process.pid && alive(m.pid)) throw new Fail(`a merge of ${m.task} is running (pid ${m.pid}); wait for it (delete ${mergingFile(c)} if no driver is running)`);
  const into = join(c.dir, "worktrees", INTEGRATION);
  stopCheck(c);
  let done = false; // killed after its commit, before the board heard of it
  if (existsSync(into)) {
    done = m.before !== undefined && mustGit(into, "rev-parse", "HEAD") !== m.before;
    // a git killed mid-write leaves its lock
    rmSync(resolve(into, git(into, "rev-parse", "--git-path", "index.lock").out.trim()), { force: true });
    const t = { id: m.task } as Task;
    const edits = git(into, "diff", "--binary").out;
    if (edits !== "") {
      const patch = join(c.dir, "leftovers", m.task, "cut-off.patch");
      mkdirSync(dirname(patch), { recursive: true });
      writeFileSync(patch, edits);
      out(`${m.task}: changes made in the integration worktree since are in ${patch}\n`);
    }
    setAsideLeftovers(c, t, into);
    git(into, "restore", "--worktree", "--", ".");
    if (git(into, "rev-parse", "--verify", "--quiet", "MERGE_HEAD").out.trim() === m.head) git(into, "merge", "--abort");
    git(into, "restore", "--staged", "--worktree", "--", ".");
    setAsideLeftovers(c, t, into);
  }
  rmSync(mergingFile(c), { force: true });
  out(done ? `${m.task}: its merge was cut off just after its commit, which stays: driver merge ${m.task} records it on the board\n` : `${m.task}: its merge was cut off before it was done; the integration worktree is as it was before it\n`);
}

// Stops the check a killed driver left running, if it is still the one recorded.
function stopCheck(c: Ctx): void {
  const file = join(c.dir, "check.pid");
  if (!existsSync(file)) return;
  const pid = Number(readFileSync(file, "utf8").trim());
  const cwd = pid > 1 ? spawnSync("ps", ["-o", "pgid=", "-o", "command=", "-p", String(pid)], { encoding: "utf8" }).stdout ?? "" : "";
  // it leads its own group, and runs a shell on a command
  if (new RegExp(`^\\s*${pid}\\s+\\S*sh -c `).test(cwd)) {
    for (const sig of ["SIGTERM", "SIGKILL"] as const) {
      try {
        process.kill(-pid, sig);
      } catch {
        // gone
      }
      if (sig === "SIGTERM") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
  }
  rmSync(file, { force: true });
}

function merge(c: Ctx, pos: string[]): number {
  recoverMerge(c);
  try {
    return mergeTask(c, pos);
  } finally {
    if (readMerging(c)?.pid === process.pid) rmSync(mergingFile(c), { force: true });
    rmSync(join(c.dir, "check.pid"), { force: true });
  }
}

function mergeTask(c: Ctx, pos: string[]): number {
  const board = needBoard(c);
  const t = task(board, pos[0]);
  // a task blocked at its merge (its check failed there, say), after its review passed, is tried
  // again once the lead fixed what failed; one its worker or reviewer blocked goes through retry
  const again = t.state === "blocked" && t.backend !== "subagent" && t.blocked_at === "merge" && t.verified_sha !== undefined;
  if (t.state === "blocked" && !again) throw new Fail(`${t.id} was blocked before its merge (by its worker or its review), not at it: retry it instead`);
  if (t.state !== "review" && !again) throw new Fail(`${t.id} is ${t.state}; only a task in review merges`);
  const wt = join(c.dir, "worktrees", t.id);
  const into = join(c.dir, "worktrees", INTEGRATION);
  const branch = t.branch ?? `bfw/${c.run}/${t.id}`;
  if (mustGit(into, "status", "--porcelain") !== "") throw new Fail(`the integration worktree ${into} has uncommitted changes; clean it first`);
  const block = (reason: string) => {
    boardOp(c.dir, "move", { id: t.id, to: "blocked", reason, blocked_at: "merge" });
    process.stderr.write(`${t.id}: blocked: ${reason}\n`);
    return 1;
  };
  let head: string;
  if (t.backend === "cloud" || t.backend === "runner") {
    const got = cloudHead(c, t, branch);
    if (typeof got !== "string") return block(got.why);
    head = got;
  } else {
    if (mustGit(wt, "status", "--porcelain") !== "") return block("its worktree has uncommitted changes");
    head = mustGit(wt, "rev-parse", "HEAD");
    if (!t.verified_sha || !head.startsWith(t.verified_sha)) return block(`its head ${head.slice(0, 12)} isn't the verified sha ${t.verified_sha ?? "(none)"}`);
    const tip = git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).out.trim();
    if (tip !== head) return block(`its branch ${branch} is at ${tip.slice(0, 12) || "nothing"}, not the verified sha ${head.slice(0, 12)}`);
  }

  // A worker never changes what judges its work, however it wrote the change (the guard only
  // sees Edit and Write): the branch's own changes since it left the integration branch, so the
  // lead's acceptance tests committed there since don't count. Renames count as both paths.
  const base = git(into, "merge-base", "HEAD", head);
  if (base.code !== 0) return block(`its head ${head.slice(0, 12)} shares no history with bfw/${c.run}/main`);
  const touched = mustGit(into, "diff", "--name-only", "--no-renames", "-z", base.out.trim(), head).split("\0").filter(f => JUDGED.test(f));
  if (touched.length > 0) return block(`it changes files that judge the work, which a worker never edits: ${touched.slice(0, 5).join(", ")}${touched.length > 5 ? ", …" : ""}`);

  // From here the integration worktree was clean, so anything in it that isn't the merge came
  // from the done_check; on every way out but success it goes back to how it was.
  const restore = () => restoreTree(into);
  writeFileSync(mergingFile(c), `${JSON.stringify({ task: t.id, head, before: mustGit(into, "rev-parse", "HEAD"), pid: process.pid } satisfies Merging)}\n`);
  const grouped = (cmd: string, cwd: string, timeout: number) => groupedIn(cmd, cwd, timeout, join(c.dir, "check.pid"));
  try {
    // The verified commit itself, not the branch: a branch can move after the check.
    const m = git(into, "merge", "--no-ff", "--no-commit", head);
    if (m.code !== 0) {
      const files = git(into, "diff", "--name-only", "--diff-filter=U").out.trim().split("\n").filter(Boolean);
      restore();
      return block(`merge conflict in ${files.join(", ") || "the merge"}: ${(m.out + m.err).trim().split("\n").pop()}`);
    }
    const merging = git(into, "rev-parse", "--verify", "--quiet", "MERGE_HEAD").code === 0;
    setAsideLeftovers(c, t, into);
    // the task may have changed the dependencies: install them as merged before the check
    if (board.install !== undefined) {
      const inst = grouped(board.install, into, 900_000);
      if (inst.status !== 0) {
        restore();
        return block(`install failed after merging (${board.install}): ${tailOf(inst)}`);
      }
    }
    // Run even when there is nothing new to merge: a worker that committed nothing still has to
    // pass its check.
    const check = grouped(t.done_check, into, 600_000);
    if (check.status !== 0) {
      restore();
      return block(`done_check failed after merging (${check.error ? "timed out" : `exit ${check.status}`}): ${tailOf(check)}`);
    }
    // A task that changes files an earlier merged task owns could break that task's work
    // where its own check doesn't look: that task's check runs again on the merged result.
    const mine = mustGit(into, "diff", "--name-only", "--no-renames", "-z", base.out.trim(), head).split("\0").filter(Boolean);
    for (const o of board.tasks) {
      if (o.id === t.id || o.state !== "merged" || o.reverted !== undefined) continue;
      const theirs = mine.filter(f => o.files.some(g => matchesGlob(f, g.replace(/^\.\//, ""))));
      if (theirs.length === 0) continue;
      // what both checks start with (a build, say) has just passed on this exact tree
      const own = withoutShared(o.done_check, t.done_check);
      const again = grouped(own, into, 600_000);
      if (again.status !== 0) {
        restore();
        return block(`it changes ${theirs.slice(0, 3).join(", ")}, which ${o.id} (merged earlier) owns, and ${o.id}'s done_check now fails on the merged result (${again.error ? "timed out" : `exit ${again.status}`}): ${tailOf(again)}`);
      }
    }
    // the run's own check of the combined code: what no single task's check looks at
    if (board.merge_check !== undefined) {
      const all = grouped(board.merge_check, into, 900_000);
      if (all.status !== 0) {
        restore();
        return block(`the run's merge_check failed on the merged result (${all.error ? "timed out" : `exit ${all.status}`}): ${tailOf(all)}`);
      }
    }
    const changed = [...mustGit(into, "diff", "--name-only").split("\n"), ...mustGit(into, "ls-files", "--others", "--exclude-standard").split("\n")].filter(Boolean);
    if (changed.length > 0) {
      restore();
      return block(`done_check changed files in the integration worktree: ${changed.slice(0, 5).join(", ")}`);
    }
    if (!merging) {
      out(boardOp(c.dir, "move", { id: t.id, to: "merged" }));
      return out(`${t.id}: already in bfw/${c.run}/main\n`);
    }
    // the worker's conclusion goes into git with its code
    const body = [t.summary ?? "", ...(t.checks ?? []).map(x => `- ${x}`)].filter(Boolean).join("\n");
    mustGit(into, "commit", "-q", "--no-edit", "-m", `bfw: merge ${t.id}: ${t.title.slice(0, 60)}`, ...(body ? ["-m", body] : []));
  } catch (err) {
    try {
      restore();
    } catch {
      // the worktree may be gone
    }
    return block(`merge failed: ${(err as Error).message.split("\n")[0]}`);
  }
  out(boardOp(c.dir, "move", { id: t.id, to: "merged" }));
  out(`${t.id}: merged into bfw/${c.run}/main\n`);
  if (hasCloud(c)) {
    // cloud tasks start from origin's copy, so it must hold every merge before the next starts
    const p = pushIntegration(c);
    if (p !== undefined) {
      process.stderr.write(`${t.id} is merged here, but pushing bfw/${c.run}/main failed: ${p}\nPush it before the next cloud task starts.\n`);
      return 1;
    }
  }
  return 0;
}

// ---------- cloud tasks ----------
// A cloud worker is a cloud session the lead starts with the app's start_session: no script can.
// The driver gets everything else ready, and reads the result from what the worker pushes: its
// branch bfw/<run>/<task>, ending in an empty commit whose message is the report.

function startCloud(c: Ctx, board: Board, t: Task, branch: string): number {
  if (git(c.repo, "remote", "get-url", "origin").code !== 0) throw new Fail(`${t.id} is a cloud task, and this repo has no origin remote to share branches through`);
  if (git(c.repo, "ls-remote", "--exit-code", "origin", `refs/heads/${branch}`).code === 0) throw new Fail(`branch ${branch} already exists on origin`);
  const hand = byHandReason();
  const rule = archiveRuleProblem(c);
  if (rule !== undefined && hand === undefined) throw new Fail(rule);
  const problem = integrationProblem(c);
  if (problem !== undefined) throw new Fail(problem);
  const said = (c.flags.approved ?? "").trim();
  const approvedFile = join(c.dir, "approved.txt");
  if (said !== "") writeFileSync(approvedFile, `${said}\n`);
  const approved = existsSync(approvedFile) ? readFileSync(approvedFile, "utf8").trim() : "";
  out(boardOp(c.dir, "move", { id: t.id, to: "running", branch }));
  try {
    const p = pushIntegration(c);
    if (p !== undefined) throw new Fail(p);
    const r = ledger(c, "plan", "remote-branch", "--repo", c.repo, "--remote", "origin", "--name", branch, "--into", `bfw/${c.run}/main`, "--task", t.id);
    mkdirSync(join(c.dir, "briefs"), { recursive: true });
    const file = join(c.dir, "briefs", `${t.id}.md`);
    const brief = briefFor(board, t, branch, CLOUD_BRIEF, workingHere(c), approved);
    writeFileSync(file, brief);
    const got = launchCloud(c, t, brief, hand);
    if ("session" in got) {
      recordSession(c, t, got.session);
      return out(`${t.id}: cloud session ${got.session} started (https://claude.ai/code/${got.session})\n`);
    }
    const prompts = promptingRules(c);
    out(`${t.id}: claimed, but its cloud session didn't start: ${got.why}\nStart it with start_session (target "cloud", in auto mode if it takes one) or at claude.ai/code, the brief in ${file} as its prompt, then run:\n  driver attach ${t.id} --session <its id>\n(remote branch record ${r})\n${prompts === undefined ? "" : `${prompts}\n`}${rule === undefined ? "" : `note: ${rule}. Or archive it yourself when its task ends, and run finish with --archived\n`}${approved === "" ? `note: the brief doesn't say that the user approved its pushes; a session that may push only its own branch can stop there. Give start --approved "<what they said yes to>"\n` : ""}`);
    return 0;
  } catch (err) {
    boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `couldn't start: ${(err as Error).message}` });
    throw err;
  }
}

// Rules that let a cloud session call archive_session without a prompt.
const ARCHIVE_RULES = new Set(["mcp__claude-code-remote__archive_session", "mcp__claude-code-remote__*", "mcp__claude-code-remote"]);

// Why a cloud worker couldn't archive its own session when its task ends, or undefined. A cloud
// session reads .claude/settings.json from the branch it starts on: origin's default branch, or
// the lead's branch if it is pushed. Without the rule there, its archive waits at a prompt.
function archiveRuleProblem(c: Ctx): string | undefined {
  // a HEAD that names a missing branch lists no symref: then the default is unknown
  const def = /ref: refs\/heads\/(\S+)\s+HEAD/.exec(git(c.repo, "ls-remote", "--symref", "origin", "HEAD").out)?.[1];
  if (def === undefined) return "couldn't find origin's default branch, so couldn't check that .claude/settings.json there allows archive_session";
  const refs = [def];
  const cur = git(c.repo, "symbolic-ref", "--short", "-q", "HEAD").out.trim();
  if (cur !== "" && cur !== def && git(c.repo, "ls-remote", "--exit-code", "origin", `refs/heads/${cur}`).code === 0) refs.push(cur);
  for (const ref of refs) {
    const f = git(c.repo, "fetch", "-q", "origin", `+refs/heads/${ref}:${FETCHED}`);
    if (f.code !== 0) return `couldn't fetch origin/${ref}: ${f.err.trim().split("\n")[0]}`;
    const show = git(c.repo, "show", `${FETCHED}:.claude/settings.json`);
    let why = "doesn't exist";
    if (show.code === 0) {
      try {
        const p = (JSON.parse(show.out.replace(/^\uFEFF/, "")) as { permissions?: { allow?: unknown; deny?: unknown } } | null)?.permissions;
        const has = (list: unknown) => Array.isArray(list) && list.some(x => typeof x === "string" && ARCHIVE_RULES.has(x));
        why = has(p?.deny) ? "denies archive_session" : has(p?.allow) ? "" : "doesn't allow archive_session";
      } catch {
        why = "isn't valid JSON";
      }
    }
    if (why !== "") {
      return `.claude/settings.json on origin/${ref} ${why}, so a cloud worker's session can't archive itself when its task ends. Add "mcp__claude-code-remote__archive_session" to permissions.allow there (the setup skill does), commit and push it`;
    }
  }
  return undefined;
}

// What a worker does on every task. A session started with start_session may not run in auto
// mode, and then it asks the user about each of these unless the settings it starts with allow it.
const WORKER_RULES = ["Edit", "Bash(git commit *)", "Bash(git push origin bfw/*)"];

// Why a hand-started cloud session will ask the user about its routine work, or undefined: the
// rules missing from .claude/settings.json on origin's default branch.
function promptingRules(c: Ctx, rules = WORKER_RULES, doing = "each edit, commit and push"): string | undefined {
  const def = /ref: refs\/heads\/(\S+)\s+HEAD/.exec(git(c.repo, "ls-remote", "--symref", "origin", "HEAD").out)?.[1];
  if (def === undefined || git(c.repo, "fetch", "-q", "origin", `+refs/heads/${def}:${FETCHED}`).code !== 0) return undefined;
  const show = git(c.repo, "show", `${FETCHED}:.claude/settings.json`);
  let allow: unknown = [];
  try {
    if (show.code === 0) allow = (JSON.parse(show.out.replace(/^\uFEFF/, "")) as { permissions?: { allow?: unknown } } | null)?.permissions?.allow ?? [];
  } catch {
    return undefined; // archiveRuleProblem already refused a file that isn't JSON
  }
  const missing = rules.filter(r => !(Array.isArray(allow) && allow.includes(r)));
  if (missing.length === 0) return undefined;
  return `If a session doesn't run in auto mode, it will ask the user before ${doing}: .claude/settings.json on origin/${def} doesn't allow ${missing.join(", ")}. The setup skill's settings do; ask the user before you commit them there.`;
}

function attach(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  const session = c.flags.session ?? "";
  if (t.backend !== "cloud") throw new Fail(`${t.id} is a ${t.backend} task, not a cloud one`);
  if (t.state !== "running") throw new Fail(`${t.id} is ${t.state}; attach the session right after start`);
  if (t.worker) throw new Fail(`${t.id} is already attached to ${t.worker}`);
  if (!/^(session_|cse_)[A-Za-z0-9_-]{1,100}$/.test(session)) throw new Fail(`--session ${JSON.stringify(session)} isn't a cloud session id (session_… or cse_…)`);
  recordSession(c, t, session);
  return 0;
}

function recordSession(c: Ctx, t: Task, session: string): void {
  const id = ledger(c, "plan", "cloud-session", "--session", session, "--task", t.id);
  ledger(c, "live", id);
  out(boardOp(c.dir, "worker", { id: t.id, worker: session }));
}

// Why the lead starts cloud sessions by hand here, or undefined. Signed out, `claude --cloud`
// would sit at its first-run screens until the timeout.
function byHandReason(): string | undefined {
  if (process.env.BFW_CLOUD_LAUNCH === "manual") return "BFW_CLOUD_LAUNCH is manual";
  return signedOut() ? SIGNED_OUT : undefined;
}

// Starts the task's cloud session with `claude --cloud`. That refuses to run without a terminal,
// so it runs under script(1), which gives it a pseudo-terminal; it prints the new session's id
// and exits. Returns the id, or why there is none.
function launchCloud(c: Ctx, t: Task, prompt: string, hand = byHandReason()): { session: string } | { why: string } {
  if (hand !== undefined) return { why: hand };
  mkdirSync(join(c.dir, "workers"), { recursive: true });
  const log = join(c.dir, "workers", `${t.id}.cloud.log`);
  // auto mode: a cloud session asks before archive_session whatever the repo's settings allow,
  // and in auto mode its own check decides instead, so the worker can archive itself at finish
  // with no one there (tested). Its other tools go through that check too.
  const argv = [process.env.BFW_CLAUDE || "claude", "--cloud", prompt, "--name", `bfw ${c.run}: ${t.id}`, "--permission-mode", "auto"];
  const env: Record<string, string | undefined> = { ...process.env };
  for (const k of PARENT_ENV) delete env[k];
  const quote = (a: string) => `'${a.replace(/'/g, "'\\''")}'`;
  // flushed as it goes (-F, -f): a launch that hangs is killed, and its log says why
  const args = process.platform === "darwin" ? ["-qF", log, ...argv] : ["-qefc", argv.map(quote).join(" "), log];
  const r = spawnSync("script", args, { cwd: c.repo, env, stdio: ["ignore", "ignore", "pipe"], encoding: "utf8", timeout: (Number(process.env.BFW_CLOUD_LAUNCH_SEC) || 180) * 1000 });
  const text = existsSync(log) ? readFileSync(log, "utf8").replace(/\x1b\[[0-9;?<>=]*[A-Za-z]|\x1b\][^\x07]*\x07|\x1b[()][A-Za-z0-9]|\r|\x04/g, "") : "";
  // a session that was created counts, even if the command then hung or failed
  const id = /Created cloud session[^\n]*\n[\s\S]*?\b(session_[A-Za-z0-9_-]{1,100})/.exec(text)?.[1];
  if (id !== undefined) return { session: id };
  // it waits at the prompt until the timeout: say why, not just that it timed out
  if (/Trust this folder\?/.test(text)) return { why: `claude --cloud stopped at its "Trust this folder?" prompt: Claude Code hasn't trusted ${c.repo} yet. Run \`claude\` there once, trust it and quit` };
  if (/Choose\s*the\s*text\s*style/i.test(text)) return { why: "claude --cloud stopped at its first-run screens: run `claude` once in a terminal and finish them" };
  if (r.error) return { why: `couldn't run script: ${r.error.message}` };
  const said = `${text}\n${r.stderr ?? ""}`.split("\n").map(l => l.trim()).filter(Boolean).slice(-2).join(" / ");
  return { why: `claude --cloud printed no session id (exit ${r.status ?? r.signal})${said ? `: ${said}` : ""}` };
}

// ---------- runners ----------
// A runner is a cloud session lent to the run: runner.ts there runs each runner task the driver
// hands it as a fresh `claude -p` worker on that machine, and pushes the result as a cloud worker
// does, with what the worker cost. The user approves one session start (and one archive) per
// runner, not per task, and run drives runner tasks as it does local ones. Tasks are handed over
// on bfw/<run>/runners, which only the driver writes: .bfw/runner.ts and runners.json, and an
// assignment per task under queue/<runner>/. finish-run deletes it, and the runners then stop.

// One task at a time on each: a worker has its runner's whole machine (a Rust build needs it).
type Runners = { names: string[]; sessions: Record<string, string> };

// The commands a runner session runs: allowed, it asks the user nothing while the run goes on.
const RUNNER_RULES = ["Bash(git restore --source=refs/bfw/runners *)", "Bash(node .bfw/runner.ts *)"];

function readRunners(c: Ctx): Runners | undefined {
  const f = join(c.dir, "runners.json");
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as Runners) : undefined;
}

function saveRunners(c: Ctx, r: Runners): void {
  writeFileSync(join(c.dir, "runners.json"), `${JSON.stringify(r, null, 2)}\n`);
}

function runners(c: Ctx, pos: string[]): number {
  if (pos[0] === "start") return runnersStart(c);
  if (pos[0] === "attach") return runnersAttach(c, pos[1]);
  if (pos[0] !== undefined) throw new Fail(`no runners ${pos[0]}: use runners start, runners attach <name> or runners`);
  const r = readRunners(c);
  if (r === undefined) return out("no runners for this run: driver runners start --count <n>\n");
  const board = needBoard(c);
  return out(
    r.names
      .map(n => {
        const mine = board.tasks.filter(t => t.worker === `runner:${n}` && (t.state === "running" || t.state === "review"));
        return `${n}\t${r.sessions[n] ? `https://claude.ai/code/${r.sessions[n]}` : "(no session attached)"}\t${mine.map(t => `${t.id} (${t.state}${t.state === "running" && t.started_at !== undefined ? ` for ${Math.round((Date.now() - Date.parse(t.started_at)) / 60_000)} min` : ""})`).join(", ") || "idle"}\n`;
      })
      .join(""),
  );
}

function runnersStart(c: Ctx): number {
  needBoard(c);
  if (c.flags.slots !== undefined) throw new Fail("a runner runs one task at a time, so each worker has a machine to itself: for more at once, start more runners");
  if (readRunners(c) !== undefined) throw new Fail("this run's runners are started already: driver runners shows them");
  const count = Number(c.flags.count ?? "");
  if (!Number.isInteger(count) || count < 1 || count > 20) throw new Fail("--count takes the number of runners, 1 to 20");
  const approved = (c.flags.approved ?? "").trim();
  if (approved === "") throw new Fail('--approved "<what the user said yes to, with its time and money limits>" is required: it opens each runner\'s brief, since a cloud session may stop and ask before it runs a script for hours with nothing said about who agreed to it');
  if (git(c.repo, "remote", "get-url", "origin").code !== 0) throw new Fail("runners need an origin remote to share branches through");
  if (signedOut()) throw new Fail(`${SIGNED_OUT}, and run reviews what runners do with \`claude -p\` here: use cloud tasks, or run \`claude auth login\``);
  const branch = `bfw/${c.run}/runners`;
  if (git(c.repo, "ls-remote", "--exit-code", "origin", `refs/heads/${branch}`).code === 0) throw new Fail(`${branch} already exists on origin`);
  const rule = archiveRuleProblem(c);
  if (rule !== undefined) throw new Fail(rule);
  const p = pushIntegration(c);
  if (p !== undefined) throw new Fail(p);
  const names = Array.from({ length: count }, (_, i) => `r${i + 1}`);
  const rec = ledger(c, "plan", "remote-branch", "--repo", c.repo, "--remote", "origin", "--name", branch);
  writeQueue(c, { ".bfw/runner.ts": readFileSync(RUNNER, "utf8"), "runners.json": `${JSON.stringify({ run: c.run, names }, null, 2)}\n` });
  ledger(c, "live", rec);
  saveRunners(c, { names, sessions: {} });
  out(`${branch} on origin holds the runners' queue\n`);
  mkdirSync(join(c.dir, "briefs"), { recursive: true });
  const here = workingHere(c);
  for (const name of names) {
    const fill: Record<string, string> = { RUN: c.run, NAME: name, APPROVED: approved, WORKING_HERE: here === "" ? "" : `## Working in this repo\n\nFrom the repo's BRUTE_FORCE_WALL.md:\n\n${here}\n` };
    const brief = readFileSync(RUNNER_BRIEF, "utf8").replace(/\{\{([A-Z_]+)\}\}/g, (m, k: string) => fill[k] ?? m);
    const file = join(c.dir, "briefs", `runner-${name}.md`);
    writeFileSync(file, brief);
    const got = launchCloud(c, { id: `runner-${name}` } as Task, brief);
    if ("session" in got) {
      recordRunner(c, name, got.session);
      out(`runner ${name}: session ${got.session} started (https://claude.ai/code/${got.session})\n`);
    } else {
      out(`runner ${name}: its session didn't start: ${got.why}\nStart it with start_session (target "cloud", in auto mode if it takes one) or at claude.ai/code, the brief in ${file} as its prompt, then run:\n  driver runners attach ${name} --session <its id>\n`);
    }
  }
  const prompts = promptingRules(c, RUNNER_RULES, "each call of its runner script");
  if (prompts !== undefined) out(`${prompts}\n`);
  return 0;
}

function runnersAttach(c: Ctx, name: string | undefined): number {
  const r = readRunners(c);
  if (r === undefined) throw new Fail("no runners for this run: driver runners start --count <n>");
  if (name === undefined || !r.names.includes(name)) throw new Fail(`no runner ${JSON.stringify(name ?? "")}: this run's are ${r.names.join(", ")}`);
  if (r.sessions[name]) throw new Fail(`runner ${name} is attached to ${r.sessions[name]} already`);
  const session = c.flags.session ?? "";
  if (!/^(session_|cse_)[A-Za-z0-9_-]{1,100}$/.test(session)) throw new Fail(`--session ${JSON.stringify(session)} isn't a cloud session id (session_… or cse_…)`);
  recordRunner(c, name, session);
  return out(`runner ${name}: ${session}\n`);
}

function recordRunner(c: Ctx, name: string, session: string): void {
  ledger(c, "live", ledger(c, "plan", "cloud-session", "--session", session, "--task", `runner-${name}`));
  const r = readRunners(c)!;
  r.sessions[name] = session;
  saveRunners(c, r);
}

// A runner with no task running, if any.
function freeRunner(c: Ctx): string | undefined {
  const r = readRunners(c);
  if (r === undefined) return undefined;
  const board = needBoard(c);
  const load = (n: string) => board.tasks.filter(t => t.state === "running" && t.worker === `runner:${n}`).length;
  return r.names.find(n => load(n) === 0);
}

function startRunner(c: Ctx, board: Board, t: Task, branch: string): number {
  const r = readRunners(c);
  if (r === undefined) throw new Fail(`${t.id} is a runner task, and this run has no runners: start them with driver runners start --count <n>`);
  const name = freeRunner(c);
  if (name === undefined) throw new Fail(`every runner is busy (one task each, so each worker has its own machine)`);
  if (git(c.repo, "ls-remote", "--exit-code", "origin", `refs/heads/${branch}`).code === 0) throw new Fail(`branch ${branch} already exists on origin`);
  const problem = integrationProblem(c);
  if (problem !== undefined) throw new Fail(problem);
  out(boardOp(c.dir, "move", { id: t.id, to: "running", branch, worker: `runner:${name}` }));
  try {
    const p = pushIntegration(c);
    if (p !== undefined) throw new Fail(p);
    ledger(c, "plan", "remote-branch", "--repo", c.repo, "--remote", "origin", "--name", branch, "--into", `bfw/${c.run}/main`, "--task", t.id);
    let brief = briefFor(board, t, branch, BRIEF, workingHere(c));
    if (t.note) brief += `\n## A note from the lead\n\nThe lead's note: ${t.note}\n`;
    mkdirSync(join(c.dir, "briefs"), { recursive: true });
    writeFileSync(join(c.dir, "briefs", `${t.id}.md`), brief);
    const base = mustGit(c.repo, "rev-parse", `bfw/${c.run}/main`);
    writeQueue(c, { [`queue/${name}/${t.id}.json`]: assignment(board, t, branch, base, 0, brief) });
    return out(`${t.id}: given to runner ${name}, on ${branch}\n`);
  } catch (err) {
    boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `couldn't start: ${(err as Error).message}` });
    throw err;
  }
}

function assignment(board: Board, t: Task, branch: string, base: string, round: number, prompt: string, brief?: string): string {
  const a = { task: t.id, round, branch, base, model: t.model, ...(t.budget_usd === undefined ? {} : { budget_usd: t.budget_usd }), ...(board.install === undefined ? {} : { install: board.install }), done_check: t.done_check, prompt, ...(brief === undefined ? {} : { brief }) };
  return `${JSON.stringify(a, null, 2)}\n`;
}

// A runner task's fix round: a round 1 assignment on the same runner, which resumes the worker's
// session where it still has it. As for a cloud task, poll waits for a new report on top of the
// first one.
function fixRunner(c: Ctx, t: Task, findings: string): number {
  const name = t.worker?.replace(/^runner:/, "");
  if (!name) throw new Fail(`${t.id} has no runner`);
  const branch = t.branch ?? `bfw/${c.run}/${t.id}`;
  const f = git(c.repo, "fetch", "-q", "origin", `+refs/heads/${branch}:${FETCHED}`);
  if (f.code !== 0) throw new Fail(`couldn't fetch ${branch}: ${f.err.trim().split("\n")[0]}`);
  const tip = mustGit(c.repo, "rev-parse", FETCHED);
  const prompt = `The lead's review of your work found the problems below. Fix them in this worktree, run the done check and scripts/check.sh again, commit, and end with a new bfw-report block.\n\n${findings}`;
  const briefFile = join(c.dir, "briefs", `${t.id}.md`);
  const board = needBoard(c);
  writeQueue(c, { [`queue/${name}/${t.id}.json`]: assignment(board, t, branch, mustGit(c.repo, "rev-parse", `bfw/${c.run}/main`), t.rounds + 1, prompt, existsSync(briefFile) ? readFileSync(briefFile, "utf8") : undefined) });
  writeFileSync(baseFileOf(c, t), `${tip}\n`);
  out(boardOp(c.dir, "move", { id: t.id, to: "running", worker: `runner:${name}` }));
  return out(`${t.id}: fix round given to runner ${name}\n`);
}

// Takes a task off its runner's queue: the runner stops its worker, if any, and drops its worktree.
// Never fails the caller: a runner that can't hear it stops with the run.
function unassign(c: Ctx, t: Task): void {
  const name = t.worker?.replace(/^runner:/, "");
  if (!name || readRunners(c) === undefined) return;
  try {
    writeQueue(c, { [`queue/${name}/${t.id}.json`]: null });
  } catch (err) {
    process.stderr.write(`${t.id}: couldn't take it off runner ${name}'s queue: ${(err as Error).message}\n`);
  }
}

// A runner task's code on this machine, for its reviewer: its verified commit as a local branch
// (cloudHead) in a worktree the ledger holds. Returns why not, or undefined.
function reviewTree(c: Ctx, t: Task): string | undefined {
  const branch = t.branch ?? `bfw/${c.run}/${t.id}`;
  const got = cloudHead(c, t, branch);
  if (typeof got !== "string") return got.why;
  const path = join(c.dir, "worktrees", t.id);
  if (existsSync(path)) return undefined;
  const w = ledger(c, "plan", "worktree", "--repo", c.repo, "--path", path, "--branch", branch);
  mustGit(c.repo, "worktree", "add", "-q", path, branch);
  ledger(c, "live", w);
  return undefined;
}

// Changes files on bfw/<run>/runners (null deletes one) in one commit on top of origin's copy,
// pushed without force: only the driver writes there. No worktree: a private index builds it.
function writeQueue(c: Ctx, files: Record<string, string | null>): void {
  const branch = `bfw/${c.run}/runners`;
  const ls = git(c.repo, "ls-remote", "origin", `refs/heads/${branch}`);
  if (ls.code !== 0) throw new Fail(`couldn't reach origin: ${ls.err.trim().split("\n")[0]}`);
  const tip = ls.out.split(/\s/)[0] ?? "";
  if (tip !== "") {
    const f = git(c.repo, "fetch", "-q", "origin", `+refs/heads/${branch}:${FETCHED}`);
    if (f.code !== 0) throw new Fail(`couldn't fetch ${branch}: ${f.err.trim().split("\n")[0]}`);
  }
  const index = join(c.dir, "runners.index");
  rmSync(index, { force: true });
  const g = (args: string[], input?: string) => {
    const r = spawnSync("git", args, { cwd: c.repo, encoding: "utf8", input, env: { ...process.env, GIT_INDEX_FILE: index } });
    if (r.status !== 0) throw new Fail(`git ${args[0]}: ${(r.stderr || r.stdout).trim().split("\n")[0]}`);
    return r.stdout.trim();
  };
  try {
    g(tip === "" ? ["read-tree", "--empty"] : ["read-tree", tip]);
    for (const [path, content] of Object.entries(files)) {
      if (content === null) g(["rm", "-q", "--cached", "--ignore-unmatch", "--", path]);
      else g(["update-index", "--add", "--cacheinfo", `100644,${g(["hash-object", "-w", "--stdin"], content)},${path}`]);
    }
    const tree = g(["write-tree"]);
    if (tip !== "" && tree === mustGit(c.repo, "rev-parse", `${tip}^{tree}`)) return;
    const sha = g(["commit-tree", tree, ...(tip === "" ? [] : ["-p", tip]), "-m", "bfw: the runners' queue"]);
    const p = git(c.repo, "push", "-q", "origin", `${sha}:refs/heads/${branch}`);
    if (p.code !== 0) throw new Fail(`couldn't push ${branch}: ${(p.err || p.out).trim().split("\n")[0]}`);
  } finally {
    rmSync(index, { force: true });
  }
}

// finish-run's first step for a run with runners: the queue branch goes (it holds no work of the
// run's), and each runner, finding it gone, stops its workers and its session archives itself.
function stopRunners(c: Ctx): void {
  if (readRunners(c) === undefined) return;
  const branch = `bfw/${c.run}/runners`;
  for (const x of readLedger(c).filter(r => r.kind === "remote-branch" && r.name === branch && r.state !== "released" && r.state !== "gone")) {
    const sha = git(c.repo, "ls-remote", "origin", `refs/heads/${branch}`).out.split(/\s/)[0] ?? "";
    const d = sha === "" ? runLedger(c, "released", x.id!) : runLedger(c, "discard", x.id!, "--sha", sha, "--reason", "the runners' queue: it holds no work of the run's");
    out(d.code === 0 ? `runners: stopped (${branch} deleted); each runner's session archives itself\n` : `runners: couldn't delete ${branch}: ${d.err.trim()}\n`);
  }
}

// A blocked cloud task whose session went on (someone answered it there) and pushed a new report
// on top of the one the lead read: it is taken up as if the task had been running.
function pollBlocked(c: Ctx, t: Task): string | undefined {
  const raw = existsSync(baseFileOf(c, t)) ? readFileSync(baseFileOf(c, t), "utf8").trim() : "";
  // stopped by the lead, or never reported: what it still pushes is not wanted
  if (t.reason === STOPPED || !t.worker || !/^[0-9a-f]{40}$/.test(raw)) return undefined;
  const branch = t.branch ?? `bfw/${c.run}/${t.id}`;
  if (git(c.repo, "fetch", "-q", "origin", `+refs/heads/${branch}:${FETCHED}`).code !== 0) return undefined;
  const tip = mustGit(c.repo, "rev-parse", FETCHED);
  if (tip === raw || git(c.repo, "merge-base", "--is-ancestor", raw, tip).code !== 0) return undefined;
  if (!mustGit(c.repo, "log", "-1", "--format=%B", tip).includes("```bfw-report")) return undefined;
  boardOp(c.dir, "move", { id: t.id, to: "running", worker: t.worker, reported: true });
  return pollCloud(c, task(needBoard(c), t.id));
}

// Reads a running cloud task's pushed report, if there is one; returns a line if it moved.
function pollCloud(c: Ctx, t: Task): string | undefined {
  const branch = t.branch ?? `bfw/${c.run}/${t.id}`;
  // in a fix round, or after an answer, the last report is old news, and the work builds on it
  let base = "";
  const baseFile = baseFileOf(c, t);
  if (t.rounds >= 1 || existsSync(baseFile)) {
    const raw = existsSync(baseFile) ? readFileSync(baseFile, "utf8").trim() : "";
    base = /^[0-9a-f]{40}$/.test(raw) ? git(c.repo, "rev-parse", "--verify", "--quiet", `${raw}^{commit}`).out.trim() : "";
    if (base === "") return boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `its record ${baseFile} is missing or not a commit, so the last report can't be told from a new one` });
  }
  const f = git(c.repo, "fetch", "-q", "origin", `+refs/heads/${branch}:${FETCHED}`);
  if (f.code === 0) {
    const tip = mustGit(c.repo, "rev-parse", FETCHED);
    const rec = taskRecords(c, t).find(r => r.kind === "remote-branch");
    if (rec !== undefined) runLedger(c, "live", rec.id);
    if (base !== "" && tip !== base && git(c.repo, "merge-base", "--is-ancestor", base, tip).code !== 0) {
      return boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `its worker rewrote ${branch}: its last report ${base.slice(0, 12)} is no longer in its history` });
    }
    const message = tip === base ? "" : mustGit(c.repo, "log", "-1", "--format=%B", tip);
    if (message.includes("```bfw-report")) {
      const bad = reportShape(c, tip);
      if (bad !== undefined) return boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `the report commit ${bad}; it must be an empty commit on top of the work` });
      const parent = git(c.repo, "rev-parse", "--verify", "--quiet", `${tip}^1`).out.trim();
      const sha = /"verified_sha"\s*:\s*"([0-9a-f]{7,40})"/.exec(message)?.[1];
      // a runner adds what its worker cost, which a cloud session can't see
      const cost = t.backend === "runner" ? Number(/^bfw-cost-usd: ([0-9.]+)$/m.exec(message)?.[1]) : NaN;
      if (cost > 0) boardOp(c.dir, "cost", { id: t.id, usd: cost });
      if (sha !== undefined && !parent.startsWith(sha)) {
        return boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `the report's verified_sha ${sha} isn't the commit under the report (${parent.slice(0, 12)})` });
      }
      if (t.backend !== "cloud") return boardOp(c.dir, "report", { id: t.id, text: message });
      mkdirSync(dirname(baseFile), { recursive: true });
      writeFileSync(baseFile, `${tip}\n`);
      return `${boardOp(c.dir, "report", { id: t.id, text: message })}${t.id}: once its session's turn has ended, record what it cost: driver cost ${t.id}=<usd>\n`;
    }
  } else if (base !== "" && /couldn't find remote ref|not our ref/i.test(f.err)) {
    return boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `${branch} was deleted from origin after its last report` });
  } else if (!/couldn't find remote ref|not our ref/i.test(f.err)) {
    // origin unreachable: no news either way, so it doesn't count toward the timeout
    process.stderr.write(`${t.id}: couldn't fetch ${branch}: ${f.err.trim().split("\n")[0]}\n`);
    return undefined;
  }
  const limit = Number(process.env.BFW_CLOUD_TIMEOUT_MIN ?? 90) * 60_000;
  const since = Date.parse(t.started_at ?? "");
  if (Number.isFinite(since) && Date.now() - since >= limit) {
    const who = t.backend === "runner" ? `${t.worker?.replace(/^runner:/, "runner ") ?? "its runner"} (look at its session)` : "the cloud worker; stop its session in the app";
    return boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `no report after ${limit / 60_000} min from ${who}` });
  }
  return undefined;
}

// The commit to merge for a cloud task: the verified commit under its report, made a local
// branch (ledgered, tracking the integration branch so it can be deleted once merged there).
function cloudHead(c: Ctx, t: Task, branch: string): string | { why: string } {
  const head = cloudTip(c, t, branch);
  if (typeof head !== "string") return head;
  const have = git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).out.trim();
  if (have === "") {
    const b = ledger(c, "plan", "branch", "--repo", c.repo, "--name", branch, "--task", t.id);
    mustGit(c.repo, "branch", "--no-track", branch, head);
    mustGit(c.repo, "branch", `--set-upstream-to=bfw/${c.run}/main`, branch);
    ledger(c, "live", b);
  } else if (have !== head) {
    // a later round: a runner task's review worktree holds the branch at the last round's work; a
    // cloud task's branch was made by a merge that was blocked. Forward only, and only the run's.
    const wt = join(c.dir, "worktrees", t.id);
    const ours = readLedger(c).some(r => r.kind === "branch" && r.name === branch && OPEN(r));
    const forward = ours && git(c.repo, "merge-base", "--is-ancestor", have, head).code === 0;
    const ff = !forward ? undefined : existsSync(wt) ? git(wt, "merge", "-q", "--ff-only", head) : git(c.repo, "fetch", "-q", ".", `${head}:refs/heads/${branch}`);
    if (ff?.code !== 0) return { why: `a local ${branch} already exists at ${have.slice(0, 12)}` };
  }
  return head;
}

// The verified commit under a cloud or runner task's report on origin, or why it can't be used.
function cloudTip(c: Ctx, t: Task, branch: string): string | { why: string } {
  const f = git(c.repo, "fetch", "-q", "origin", `+refs/heads/${branch}:${FETCHED}`);
  if (f.code !== 0) return { why: `couldn't fetch ${branch}: ${f.err.trim().split("\n")[0]}` };
  const tip = mustGit(c.repo, "rev-parse", FETCHED);
  const head = git(c.repo, "rev-parse", "--verify", "--quiet", `${tip}^1`).out.trim();
  if (!mustGit(c.repo, "log", "-1", "--format=%B", tip).includes("```bfw-report")) return { why: `${branch} on origin no longer ends in its report commit` };
  const bad = reportShape(c, tip);
  if (bad !== undefined) return { why: `the report commit ${bad}` };
  if (!t.verified_sha || !head.startsWith(t.verified_sha)) return { why: `the commit under its report ${head.slice(0, 12)} isn't the verified sha ${t.verified_sha ?? "(none)"}` };
  return head;
}

// What is wrong with a report commit, or undefined: it must have one parent and change nothing,
// so that merging the commit under it merges everything the branch holds.
function reportShape(c: Ctx, tip: string): string | undefined {
  const parents = mustGit(c.repo, "rev-list", "--parents", "-n", "1", tip).split(" ").length - 1;
  if (parents !== 1) return `has ${parents} parents`;
  if (mustGit(c.repo, "rev-parse", `${tip}^{tree}`) !== mustGit(c.repo, "rev-parse", `${tip}^1^{tree}`)) return "changes files";
  return undefined;
}

function hasCloud(c: Ctx): boolean {
  return needBoard(c).tasks.some(t => t.backend === "cloud" || t.backend === "runner");
}

// Why bfw/<run>/main can't go to origin, or undefined: origin unreachable, or its copy has
// commits this run's lacks.
function integrationProblem(c: Ctx): string | undefined {
  const main = `bfw/${c.run}/main`;
  const remote = git(c.repo, "ls-remote", "origin", `refs/heads/${main}`);
  if (remote.code !== 0) return `couldn't reach origin: ${remote.err.trim().split("\n")[0]}`;
  const theirs = remote.out.split(/\s/)[0] ?? "";
  if (theirs === "") return undefined;
  const f = git(c.repo, "fetch", "-q", "origin", `refs/heads/${main}`);
  if (f.code !== 0) return `couldn't fetch ${main}: ${f.err.trim().split("\n")[0]}`;
  if (git(c.repo, "merge-base", "--is-ancestor", theirs, main).code !== 0) return `${main} on origin has diverged from this one (it has commits this run didn't make); not pushing over it`;
  return undefined;
}

// Puts bfw/<run>/main on origin: the only push the driver makes, never with force. If origin's
// copy has commits this one lacks, nothing is pushed: someone else wrote there. Returns why it
// failed, or undefined.
function pushIntegration(c: Ctx): string | undefined {
  const main = `bfw/${c.run}/main`;
  const problem = integrationProblem(c);
  if (problem !== undefined) return problem;
  if (!taskRecords(c, { id: "", branch: main } as Task).some(r => r.kind === "remote-branch")) {
    ledger(c, "live", ledger(c, "plan", "remote-branch", "--repo", c.repo, "--remote", "origin", "--name", main, "--result", "yes"));
  }
  const p = git(c.repo, "push", "-q", "origin", `refs/heads/${main}:refs/heads/${main}`);
  return p.code === 0 ? undefined : `push failed: ${(p.err || p.out).trim().split("\n")[0]}`;
}

// The files listed under "## Copy into worktrees" in the main checkout's BRUTE_FORCE_WALL.md that
// a worktree lacks: git-ignored regular files inside the repo, such as .env. Anything else on the
// list is named on stderr and skipped. Cleanup lets a worktree go with these in it (--copied).
function toCopy(c: Ctx): string[] {
  const file = join(c.repo, "BRUTE_FORCE_WALL.md");
  if (!existsSync(file)) return [];
  const section = /^## Copy into worktrees[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(readFileSync(file, "utf8"))?.[1] ?? "";
  const listed = [...section.matchAll(/^[ \t]*[-*][ \t]+`([^`]+)`/gm)].map(m => m[1]!.replace(/^\.\//, ""));
  const ok: string[] = [];
  const skipped: string[] = [];
  for (const f of listed) {
    const full = join(c.repo, f);
    const why =
      f.startsWith("/") || f.split("/").includes("..") || f.includes(",") ? "not a path inside the repo"
      : !existsSync(full) ? "missing"
      : !lstatSync(full).isFile() ? "not a file"
      : git(c.repo, "check-ignore", "-q", f).code !== 0 ? "not ignored by git, so already in the worktree"
      : undefined;
    if (why === undefined) ok.push(f);
    else skipped.push(`${f} (${why})`);
  }
  if (skipped.length > 0) process.stderr.write(`not copied: ${skipped.join(", ")}\n`);
  return ok;
}

function copyInto(c: Ctx, path: string, files: string[]): void {
  for (const f of files) {
    mkdirSync(dirname(join(path, f)), { recursive: true });
    copyFileSync(join(c.repo, f), join(path, f));
    chmodSync(join(path, f), statSync(join(c.repo, f)).mode & 0o777);
  }
}

// The "## Working here" section of the integration branch's BRUTE_FORCE_WALL.md: this repo's
// language, tools and settings, and what earlier runs learned, which every worker's brief carries.
// Read from the integration branch, so a line the lead commits there mid-run reaches the next task.
function workingHere(c: Ctx): string {
  const file = join(c.dir, "worktrees", INTEGRATION, "BRUTE_FORCE_WALL.md");
  if (!existsSync(file)) return "";
  return (/^## Working here[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(readFileSync(file, "utf8"))?.[1] ?? "").trim();
}

// What a retried task's earlier worker left for the next one: its branch, if the ledger holds it,
// and its worktree, if the ledger holds that and it is still on the branch. Anything else at
// those names isn't the run's to reuse, and start refuses as for a new task.
function earlierWork(c: Ctx, branch: string, path: string): { branch: boolean; worktree: boolean } {
  // first record what went outside the ledger (a worktree removed by hand), so a vanished
  // folder's record can't stay live beside the new one and later remove it
  const r = runLedger(c, "reconcile");
  if (r.code !== 0) throw new Fail(`ledger reconcile: ${r.err.trim()}`);
  // a record the lead kept on purpose is still the run's
  const recs = readLedger(c).filter(x => x.state !== "released" && x.state !== "gone");
  const branchThere = git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).code === 0;
  const ours = branchThere && recs.some(r => r.kind === "branch" && r.name === branch);
  if (branchThere && !ours) throw new Fail(`branch ${branch} already exists, and isn't the run's`);
  if (!existsSync(path)) return { branch: ours, worktree: false };
  const real = realpathSync(path);
  const on = git(c.repo, "worktree", "list", "--porcelain").out.split("\n\n").some(b => {
    const p = /^worktree (.+)$/m.exec(b)?.[1];
    return p !== undefined && b.split("\n").includes(`branch refs/heads/${branch}`) && existsSync(p) && realpathSync(p) === real;
  });
  if (!ours || !on || !recs.some(r => r.kind === "worktree" && r.path === path)) throw new Fail(`${path} already exists, and isn't ${branch}'s worktree`);
  return { branch: true, worktree: true };
}

const OPEN = (r: Record<string, string>) => r.state === "live" || r.state === "planned" || (r.state === "kept" && (r.kept_by === "cleanup" || r.kept_by === "owner"));

// A run's branch or folder that already exists is someone else's: planning it would let cleanup
// delete it.
function notThere(c: Ctx, branch: string, path: string): void {
  if (git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).code === 0) throw new Fail(`branch ${branch} already exists`);
  if (existsSync(path)) throw new Fail(`${path} already exists`);
}

function finish(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.state === "running" || t.state === "review" || t.state === "todo") throw new Fail(`${t.id} is ${t.state}; finish it after it is merged, failed, split or blocked`);
  // its runner lets go of it (its worker, if any, and its worktree there)
  if (t.backend === "runner") unassign(c, t);
  const review = join(c.dir, "scratch", `review-${t.id}`);
  if (existsSync(review)) removeScratch(c, review);
  if (c.flags.archived !== undefined) sessionsClosed(c, t.id);
  const ids = taskRecords(c, t).map(r => r.id);
  if (ids.length === 0) return out(`${t.id}: nothing to release\n`);
  // A cloud or runner task's branch on origin goes only if merged; a session archives itself.
  const r = runLedger(c, "cleanup", "--apply", ...(t.backend === "cloud" || t.backend === "runner" ? ["--include-remote"] : []), "--id", ids.join(","));
  out(r.out);
  if (r.code !== 0) process.stderr.write(r.err);
  if (r.code !== 0) archiveHint(c, `finish ${t.id}`, t.id);
  return r.code === 0 ? 0 : 1;
}

// Cloud sessions the lead closed itself, or that need no closing (a project's own thread): the
// ledger lets go of them without asking them anything.
function sessionsClosed(c: Ctx, id?: string): void {
  for (const x of openSessions(c, id)) ledger(c, "released", x.id!);
}

function openSessions(c: Ctx, id?: string): Array<Record<string, string>> {
  return readLedger(c).filter(x => x.kind === "cloud-session" && x.state !== "released" && x.state !== "gone" && (id === undefined || x.task === id));
}

function archiveHint(c: Ctx, cmd: string, id?: string): void {
  const open = openSessions(c, id).filter(x => x.state !== "asked");
  if (open.length > 0) process.stderr.write(`couldn't ask ${open.map(x => x.session).join(", ")} to archive ${open.length > 1 ? "themselves" : "itself"}: do it yourself (archive_session, or in the app; a project's thread can stay), then run ${cmd} --archived\n`);
}

// The run's last step. Everything the run made goes, except bfw/<run>/main while it holds work
// that isn't in the main branch yet: that is the run's result, and only the lead, with the
// user's yes, throws it away (--discard). The conclusions stay in the run folder and in git.
function finishRun(c: Ctx): number {
  const board = needBoard(c);
  const busy = board.tasks.filter(t => t.state === "running" || t.state === "review");
  if (busy.length > 0) throw new Fail(`${busy.map(t => `${t.id} is ${t.state}`).join(", ")}: merge, block or fail it first`);
  if (c.flags.discard !== undefined && !c.flags.discard.trim()) throw new Fail("--discard needs the reason");
  if (c.flags.into !== undefined) notOurs(c, "--into", c.flags.into, "the branch the result belongs in");
  if (existsSync(join(c.dir, SYNC_OPEN))) throw new Fail("a sync waits in the integration worktree: finish it (sync continue) or take it out (sync abort) first");
  recoverMerge(c);
  checkBranches(c);
  clearScratch(c);
  if (c.flags.archived !== undefined) sessionsClosed(c);
  // asked before cleanup, which judges an offer's branch against it
  const into = c.flags.into ?? mainBranch(c);
  stopRunners(c);
  const main = `bfw/${c.run}/main`;
  const tip = git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${main}`).out.trim();
  writeFileSync(join(c.dir, "SUMMARY.md"), summaryOf(board, main, tip, readSplit(c)));

  // Everything but the integration branch goes through cleanup. That one is judged below against
  // the main branch only: cleanup's own test (merged into the checked-out branch) isn't enough.
  const isMain = (x: Record<string, string>) => (x.kind === "branch" || x.kind === "remote-branch") && x.name === main;
  recordPushedOffers(c, board, into);
  const recs = readLedger(c);
  const rest = recs.filter(x => !isMain(x) && (x.state === "live" || x.state === "planned" || (x.state === "kept" && (x.kept_by === "cleanup" || x.kept_by === "owner")))).map(x => x.id!);
  const r = rest.length > 0 ? runLedger(c, "cleanup", "--apply", "--include-remote", "--id", rest.join(",")) : { code: 0, out: "", err: "" };
  out(r.out);
  if (r.code !== 0) process.stderr.write(r.err);
  if (r.code !== 0) archiveHint(c, "finish-run");
  const ours = recs.filter(x => isMain(x) && x.state !== "released" && x.state !== "gone");
  if (ours.length > 0 && tip !== "") {
    const merged = into !== "" && git(c.repo, "merge-base", "--is-ancestor", tip, into).code === 0;
    const why = merged ? `merged into ${into}` : c.flags.discard;
    for (const x of ours) {
      if (why !== undefined) {
        const d = runLedger(c, "discard", x.id!, "--sha", tip, "--reason", why);
        out(d.code === 0 ? `released\t${main}${x.kind === "remote-branch" ? " on origin" : ""} (${why})\n` : `kept\t${main}${x.kind === "remote-branch" ? " on origin" : ""}: ${d.err.trim()}\n`);
      } else {
        const where = into === "" ? "no main branch found to judge it against" : `its work isn't in ${into} yet`;
        ledger(c, "kept", x.id!, "--reason", `the run's result: ${where}`);
        out(`kept\t${main}${x.kind === "remote-branch" ? " on origin" : ""} at ${tip.slice(0, 12)}: ${where}\n`);
      }
    }
    if (why === undefined)
      out(
        `Take the result (merge ${main} or open a pull request from it), then run finish-run again${into === "" ? " with --into <the branch it went into>" : ""}. ` +
          `A squash or rebase merge leaves other commits, so it never counts as merged: then finish-run --discard "squash-merged in <where>". ` +
          `If it isn't worth keeping, finish-run --discard "<why>" with the user's yes.\n`,
      );
  }
  clearLeftovers(c);
  const current = join(c.repo, ".bfw", "current");
  if (existsSync(current) && readFileSync(current, "utf8").trim() === c.run) rmSync(current);
  out(`summary in ${join(c.dir, "SUMMARY.md")}\n`);
  const a = runLedger(c, "audit");
  out(a.out);
  return r.code === 0 && a.code === 0 ? 0 : 1;
}

// The offers someone pushed: on the ledger, so cleanup deletes them on origin once they are merged,
// and the audit names one that isn't.
function recordPushedOffers(c: Ctx, board: Board, into: string): void {
  const held = readLedger(c).filter(x => x.kind === "remote-branch").map(x => x.name);
  const offers = [...new Set(board.tasks.flatMap(t => (t.offered === undefined ? [] : [t.offered])))].filter(b => !held.includes(b));
  if (offers.length === 0 || into === "" || git(c.repo, "remote", "get-url", "origin").code !== 0) return;
  for (const b of offers) {
    if (git(c.repo, "ls-remote", "--exit-code", "origin", `refs/heads/${b}`).code !== 0) continue;
    ledger(c, "live", ledger(c, "plan", "remote-branch", "--repo", c.repo, "--remote", "origin", "--name", b, "--into", into));
  }
}

// The local branches (bfw/ ones aside) and the commit each points at, as init found them. A worker's
// script can delete or move any of them, and the command guard can't see inside scripts.
function localBranches(c: Ctx): Record<string, string> {
  const refs: Record<string, string> = {};
  for (const line of mustGit(c.repo, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/").split("\n")) {
    const [ref = "", sha = ""] = line.split(" ");
    const name = ref.slice("refs/heads/".length);
    if (name !== "" && !name.startsWith("bfw/")) refs[name] = sha;
  }
  return refs;
}

// finish-run's check of those branches: a deleted one goes back at its recorded commit, a moved one
// (rewound, or not containing the recorded commit) is reported and left alone. A fast-forward or
// no change is ordinary work. Never fails the run, and never moves a branch that still exists.
function checkBranches(c: Ctx): void {
  const file = join(c.dir, "branches.json");
  if (!existsSync(file)) return;
  // a worker with the sandbox off could have edited the record: read it as untrusted
  let recorded: unknown;
  try {
    recorded = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    recorded = undefined;
  }
  if (typeof recorded !== "object" || recorded === null || Array.isArray(recorded)) {
    out(`couldn't read ${file}, so the local branches weren't checked\n`);
    return;
  }
  for (const [name, sha] of Object.entries(recorded)) {
    if (typeof sha !== "string" || !/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(sha) || name.startsWith("-") || git(c.repo, "check-ref-format", `refs/heads/${name}`).code !== 0) {
      out(`skipped ${JSON.stringify(name)} in ${file}: not a branch and a commit\n`);
      continue;
    }
    const now = git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${name}`).out.trim();
    if (now === sha) continue;
    if (now === "") {
      // update-ref with an empty old value creates the branch only if it still doesn't exist
      const r = git(c.repo, "update-ref", `refs/heads/${name}`, sha, "");
      out(r.code === 0 ? `restored ${name} at ${sha.slice(0, 12)}, which was deleted during the run\n` : `couldn't restore ${name} at ${sha.slice(0, 12)}: ${r.err.trim()}\n`);
    } else if (git(c.repo, "merge-base", "--is-ancestor", sha, now).code !== 0) {
      out(`${name} moved during the run: was ${sha.slice(0, 12)}, now ${now.slice(0, 12)}; check it\n`);
    }
  }
}

// The branch the run's result belongs in: origin's default branch, fetched, else a local main or
// master; "" if there is none. Never HEAD: the checked-out branch may be anything.
function mainBranch(c: Ctx): string {
  let name = "";
  if (git(c.repo, "remote", "get-url", "origin").code === 0) {
    // ask origin: the local origin/HEAD is a copy made at clone time, or never
    name = /ref: refs\/heads\/(\S+)\s+HEAD/.exec(git(c.repo, "ls-remote", "--symref", "origin", "HEAD").out)?.[1] ?? "";
  }
  if (name !== "" && git(c.repo, "fetch", "-q", "origin", name).code === 0) return `origin/${name}`;
  return ["main", "master"].find(b => git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${b}`).code === 0) ?? "";
}

// Fails unless the name a flag gave is a branch, and not one of a run's own.
function notOurs(c: Ctx, flag: string, name: string, what: string): void {
  const ref = git(c.repo, "rev-parse", "--symbolic-full-name", name).out.trim();
  if (!/^refs\/(heads|remotes)\//.test(ref)) throw new Fail(`${flag} ${name} isn't a branch: name ${what}`);
  if (/^refs\/(heads|remotes\/[^/]+)\/bfw\//.test(ref)) throw new Fail(`${flag} ${name} is a run's branch, not ${what}`);
}

// The main branch sync and offer work from, as it is now: the one named, else mainBranch's.
function newestMain(c: Ctx, flag: string, name: string | undefined): string {
  if (name === undefined) {
    const main = mainBranch(c);
    if (main === "") throw new Fail(`no main branch found: name it with ${flag}`);
    // fetching failed, and what is here may be old: say so rather than call it the newest
    if (!main.startsWith("origin/") && git(c.repo, "remote", "get-url", "origin").code === 0) throw new Fail(`couldn't fetch origin's main branch; ${flag} ${main} uses the local one`);
    return main;
  }
  const remote = /^origin\/(.+)$/.exec(name)?.[1];
  if (remote !== undefined) {
    const f = git(c.repo, "fetch", "-q", "origin", remote);
    if (f.code !== 0) throw new Fail(`couldn't fetch ${name}: ${f.err.trim().split("\n")[0]}`);
  }
  notOurs(c, flag, name, "the branch the result belongs in");
  return name;
}

function summaryOf(board: Board, main: string, tip: string, branches: string[]): string {
  const unread = board.tasks.filter(t => t.cost_due || t.cost_unknown).map(t => t.id);
  const lines = [`# Run ${board.run}`, "", `Goal: ${board.spec.goal}`, "", ...(board.spec.focus === undefined ? [] : [`Focus: ${board.spec.focus}`, "", `Stops: ${board.spec.stop}`, ""]), `Result: ${main} at ${tip || "(deleted)"}`, `Cost: $${board.cost_usd ?? 0}${board.review_usd === undefined ? "" : ` (workers $${round2(board.cost_usd - board.review_usd)}, reviewers $${board.review_usd})`}${board.lead_usd === undefined ? "" : `; the lead's own: ~$${board.lead_usd}${board.lead_budget_usd === undefined ? "" : ` of $${board.lead_budget_usd}`}`}`, ...(unread.length > 0 ? [`Not in that cost, never read: ${unread.join(", ")}`] : []), ...(branches.length > 0 ? ["", "## Branches by topic", "", ...branches.map(b => `- ${b}`)] : []), "", "## Tasks", ""];
  for (const t of board.tasks) {
    lines.push(`- **${t.id}** (${t.backend}, ${t.reverted === undefined ? t.state : "merged, then reverted"}): ${t.title}`);
    if (t.reverted !== undefined) lines.push(`  reverted: ${t.reverted}`);
    if (t.offered !== undefined) lines.push(`  offered on ${t.offered}`);
    if (t.summary) lines.push(`  ${t.summary}`);
    if (t.verified_sha) lines.push(`  verified ${t.verified_sha}`);
    if (t.reason) lines.push(`  reason: ${t.reason}`);
  }
  return `${lines.join("\n")}\n`;
}

const STOPPED = "stopped by the lead";

function stop(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.backend === "cloud" && t.state === "running") {
    out(boardOp(c.dir, "move", { id: t.id, to: "blocked", reason: STOPPED }));
    return out(`${t.id}: blocked. \`finish ${t.id}\` asks its session ${t.worker ?? "(not attached)"} to archive itself once its turn ends\n`);
  }
  if (t.backend === "runner" && t.state === "running") {
    // taken off its runner's queue: the runner stops the worker and drops its worktree
    unassign(c, t);
    out(boardOp(c.dir, "move", { id: t.id, to: "blocked", reason: STOPPED }));
    return out(`${t.id}: blocked; ${t.worker?.replace(/^runner:/, "runner ") ?? "its runner"} stops its worker at its next check\n`);
  }
  if (t.state !== "running" || !t.worker) throw new Fail(`${t.id} has no running worker`);
  const proc = taskRecords(c, t).find(r => r.kind === "process" && r.pid === t.worker);
  if (proc === undefined) throw new Fail(`${t.id}'s worker ${t.worker} isn't in the ledger`);
  const r = runLedger(c, "cleanup", "--apply", "--id", proc.id);
  if (r.code !== 0) {
    process.stderr.write(r.out + r.err);
    return 1;
  }
  out(r.out);
  out(boardOp(c.dir, "move", { id: t.id, to: "blocked", reason: STOPPED }));
  return 0;
}

// Another worker for a task whose last one stopped: it starts on the same branch and worktree,
// with the earlier commits and whatever was left uncommitted, so correct work isn't paid twice.
function retry(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.state !== "blocked" && t.state !== "failed") throw new Fail(`${t.id} is ${t.state}; only a blocked or failed task is retried`);
  if (t.backend !== "local") throw new Fail(`${t.id} is a ${t.backend} task; retry is for local workers: add a new task for it instead`);
  const model = c.flags.model;
  if (model !== undefined && model.trim() === "") throw new Fail("--model needs a model name, such as sonnet");
  const note = c.flags.note;
  if (note !== undefined && note.trim() === "") throw new Fail("--note needs the text for the next worker");
  out(boardOp(c.dir, "move", { id: t.id, to: "todo", ...(model === undefined ? {} : { model: model.trim() }), ...(note === undefined ? {} : { note: note.trim() }) }));
  return out(`${t.id}: start it again for a fresh worker on bfw/${c.run}/${t.id}\n`);
}

// "a/**,b.{ts,md}" as globs: a comma inside braces belongs to its glob.
function globs(list: string): string[] {
  const found = [""];
  let depth = 0;
  for (const ch of list) {
    if (ch === "{") depth++;
    if (ch === "}") depth--;
    if (ch === "," && depth <= 0) found.push("");
    else found[found.length - 1] += ch;
  }
  return found.map(f => f.trim());
}

// A waiting task's done check, dependencies or files, when the plan was wrong: a check that needs
// a sibling's page, a dependency the check really has, a file the worker turned out to need.
function edit(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  const change: Record<string, unknown> = { id: t.id };
  if (c.flags["done-check"] !== undefined) change.done_check = c.flags["done-check"];
  const deps = c.flags["depends-on"];
  if (deps !== undefined) {
    // "" is none; a list with a blank in it is a mistake, not none
    change.depends_on = deps.trim() === "" ? [] : deps.split(",").map(d => d.trim());
    if ((change.depends_on as string[]).includes("")) throw new Fail(`--depends-on ${JSON.stringify(deps)} has a blank id: give ids separated by commas, or "" for none`);
  }
  if (c.flags.files !== undefined) change.files = globs(c.flags.files);
  const beside = c.flags["may-overlap"];
  if (beside !== undefined) change.may_overlap = beside.trim() === "" ? [] : beside.split(",").map(d => d.trim());
  return out(boardOp(c.dir, "edit", change));
}

// A blocked or failed task the lead finished itself, in the integration worktree: once that work
// is committed there, the task counts as merged (its dependents can start) and its worktree goes.
// An unmerged branch it left is kept by cleanup, as for any unmerged branch.
function resolveTask(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.state !== "blocked" && t.state !== "failed") throw new Fail(`${t.id} is ${t.state}; only a blocked or failed task is resolved`);
  const why = (c.flags.reason ?? "").trim();
  if (why === "") throw new Fail("resolve needs --reason <what you did>");
  recoverMerge(c);
  const into = join(c.dir, "worktrees", INTEGRATION);
  if (mustGit(into, "status", "--porcelain") !== "") throw new Fail(`the integration worktree has uncommitted changes: commit your work there (driver commit) first`);
  out(boardOp(c.dir, "move", { id: t.id, to: "merged", summary: `done by the lead: ${why}` }));
  return finish(c, [t.id]);
}

// A todo task that won't run (its dependency was dropped or replaced): it fails with the reason,
// so the board and SUMMARY.md say why instead of leaving it waiting.
function drop(c: Ctx, pos: string[]): number {
  const t = task(needBoard(c), pos[0]);
  if (t.state !== "todo") throw new Fail(`${t.id} is ${t.state}; only a todo task is dropped`);
  const why = (c.flags.reason ?? "").trim();
  if (why === "") throw new Fail("drop needs --reason <why it won't run>");
  return out(boardOp(c.dir, "move", { id: t.id, to: "failed", reason: `dropped: ${why}` }));
}

// A merged task the lead took back out, because measuring showed it didn't help, say: its merge
// commit is reverted on the integration branch, and the board records why, so SUMMARY.md doesn't
// list it as merged work.
function revert(c: Ctx, pos: string[]): number {
  const board = needBoard(c);
  const t = task(board, pos[0]);
  const why = (c.flags.reason ?? "").trim();
  if (why === "") throw new Fail("revert needs --reason <why it comes out>");
  const problem = revertProblem(board, t);
  if (problem !== undefined) throw new Fail(problem);
  recoverMerge(c);
  const into = join(c.dir, "worktrees", INTEGRATION);
  if (mustGit(into, "status", "--porcelain") !== "") throw new Fail("the integration worktree has uncommitted changes: commit them (driver commit) or take them out first");
  const sha = mergeOf(c, t);
  if (sha === undefined) throw new Fail(`no merge commit of ${t.id} on bfw/${c.run}/main (a task you resolved yourself has none): take its change out with driver commit, then board revert {"id": "${t.id}", "reason": ...}`);
  const r = git(into, "revert", "--no-commit", "-m", "1", sha);
  if (r.code !== 0) {
    git(into, "revert", "--abort");
    throw new Fail(`reverting ${sha.slice(0, 12)} conflicts with later work: ${(r.err || r.out).trim().split("\n")[0]}. Nothing changed`);
  }
  if (git(into, "diff", "--cached", "--quiet").code === 0) {
    git(into, "revert", "--abort");
    throw new Fail(`${t.id}'s merge ${sha.slice(0, 12)} changed nothing that is still there to take out`);
  }
  mustGit(into, "commit", "-q", "-m", `bfw: revert ${t.id}: ${t.title.slice(0, 60)}`, "-m", `Reverts ${sha}.\n\n${why}`);
  out(boardOp(c.dir, "revert", { id: t.id, reason: why }));
  return out(`${mustGit(into, "rev-parse", "--short", "HEAD")} on bfw/${c.run}/main reverts ${t.id}. Run the gate before you go on\n`);
}

// The merge commit that brought a task in, or undefined (the lead did its work, or it had none).
function mergeOf(c: Ctx, t: Task): string | undefined {
  const subject = `bfw: merge ${t.id}: `;
  return mustGit(c.repo, "log", "--format=%H %s", "--fixed-strings", `--grep=${subject}`, `bfw/${c.run}/main`).split("\n").find(l => l.slice(41).startsWith(subject))?.slice(0, 40);
}

// A throwaway checkout for the lead (a baseline build to measure against, say), kept under the
// run's folder so finish-run deletes it: the guard keeps the lead from force-removing a worktree.
function scratch(c: Ctx, pos: string[]): number {
  const board = needBoard(c);
  const name = pos[0] ?? "";
  if (name.startsWith("review-")) throw new Fail("scratch names starting with review- are the reviewers' checkouts");
  if (!RUN_ID.test(name)) throw new Fail(`scratch name ${JSON.stringify(name)}: use a-z, 0-9 and -`);
  const path = join(c.dir, "scratch", name);
  if (pos[1] !== undefined && pos[1] !== "remove") throw new Fail(`scratch ${name} ${pos[1]}: the only word after the name is remove`);
  if (pos[1] === "remove") {
    if (c.flags.at !== undefined) throw new Fail("remove takes no --at");
    if (!existsSync(path)) throw new Fail(`no scratch checkout ${name}`);
    removeScratch(c, path);
    return out(`removed scratch checkout ${name}\n`);
  }
  if (existsSync(path)) throw new Fail(`${path} exists: remove it first (scratch ${name} remove)`);
  const sha = addScratch(c, path, c.flags.at ?? mainCommit(c, board));
  return out(`scratch checkout of ${sha.slice(0, 12)} at ${path}: it is deleted with everything in it at finish-run\n`);
}

// What the run's work is measured against: the main branch as the run last brought it in.
function mainCommit(c: Ctx, board: Board): string {
  return board.synced ?? board.base ?? `bfw/${c.run}/main`;
}

function addScratch(c: Ctx, path: string, at: string): string {
  const sha = git(c.repo, "rev-parse", "--verify", "--quiet", `${at}^{commit}`).out.trim();
  if (sha === "") throw new Fail(`no commit ${at}`);
  mkdirSync(dirname(path), { recursive: true });
  mustGit(c.repo, "worktree", "add", "-q", "--detach", path, sha);
  copyInto(c, path, toCopy(c));
  return sha;
}

// The folder goes first, then git forgets the checkout (prune): no forced git remove, which the
// driver never runs.
function removeScratch(c: Ctx, path: string): void {
  rmSync(path, { recursive: true, force: true });
  git(c.repo, "worktree", "prune");
}

function clearScratch(c: Ctx): void {
  const dir = join(c.dir, "scratch");
  if (!existsSync(dir)) return;
  const names = readdirSync(dir);
  for (const n of names) removeScratch(c, join(dir, n));
  rmSync(dir, { recursive: true, force: true });
  if (names.length > 0) out(`scratch: deleted ${names.length} checkout(s): ${names.join(", ")}\n`);
}

// The lead's own work on the integration branch (acceptance tests, fixes after the gate),
// committed by the driver: a sandboxed git can't write a linked worktree's index, and the
// driver runs outside the sandbox.
function commit(c: Ctx): number {
  needBoard(c);
  if (existsSync(join(c.dir, SYNC_OPEN))) throw new Fail("a sync waits in the integration worktree: sync continue checks and commits it");
  const message = (c.flags.message ?? "").trim();
  if (message === "") throw new Fail("commit needs --message <what the commit is>");
  const into = join(c.dir, "worktrees", INTEGRATION);
  const m = readMerging(c);
  if (m !== undefined) throw new Fail(alive(m.pid) ? `a merge of ${m.task} is being checked in the integration worktree: commit once it is done` : `a merge of ${m.task} was cut off in the integration worktree: run driver merge ${m.task} first, which puts it back`);
  mustGit(into, "add", "-A");
  const joining = git(into, "rev-parse", "--verify", "--quiet", "MERGE_HEAD").code === 0; // update's conflict
  if (joining) {
    const marks = git(into, "diff", "--cached", "--check").out.split("\n").filter(l => l.includes("leftover conflict marker"));
    if (marks.length > 0) throw new Fail(`conflict markers are left: ${marks.slice(0, 5).join("; ")}`);
  }
  if (!joining && git(into, "diff", "--cached", "--quiet").code === 0) throw new Fail("nothing to commit in the integration worktree");
  mustGit(into, "commit", "-q", "-m", message);
  return out(`${mustGit(into, "rev-parse", "--short", "HEAD")} on bfw/${c.run}/main: ${message}\n`);
}

// Brings what the main branch got since the run started into bfw/<run>/main, so the final checks
// and measurements are of what will really be merged. A conflict stays in the integration
// worktree for the lead: a commit there (driver commit) ends the merge, --abort undoes it.
function update(c: Ctx): number {
  needBoard(c);
  const into = join(c.dir, "worktrees", INTEGRATION);
  const lock = join(c.dir, "run.pid");
  if (existsSync(lock) && alive(Number(readFileSync(lock, "utf8")))) throw new Fail("run is working and merges in the same worktree: update once it has stopped");
  recoverMerge(c);
  if (existsSync(join(c.dir, SYNC_OPEN))) throw new Fail("a sync waits in the integration worktree: finish it (sync continue) or take it out (sync abort) first");
  if (c.flags.abort !== undefined) {
    if (git(into, "rev-parse", "--verify", "--quiet", "MERGE_HEAD").code !== 0) throw new Fail("no update is waiting for you");
    mustGit(into, "merge", "--abort");
    return out("update undone\n");
  }
  if (mustGit(into, "status", "--porcelain") !== "") throw new Fail(`the integration worktree ${into} has uncommitted changes: commit them first (driver commit)`);
  const from = c.flags.from ?? mainBranch(c);
  if (from === "") throw new Fail("no main branch found: name what to bring in with --from <ref>");
  const sha = git(c.repo, "rev-parse", "--verify", "--quiet", `${from}^{commit}`).out.trim();
  if (sha === "") throw new Fail(`no commit ${from}`);
  if (git(into, "merge-base", "--is-ancestor", sha, "HEAD").code === 0) return out(`bfw/${c.run}/main holds ${from} (${sha.slice(0, 12)}) already\n`);
  const count = mustGit(into, "rev-list", "--count", `HEAD..${sha}`);
  const install = needBoard(c).install;
  const m = git(into, "merge", "--no-ff", "-m", `bfw: bring in ${from}`, sha);
  const next = `Then run the gate, and measure any baseline again at ${sha.slice(0, 12)} (driver scratch <name> --at ${sha.slice(0, 12)}): numbers from the old base don't compare`;
  if (m.code !== 0) {
    const files = git(into, "diff", "--name-only", "--diff-filter=U").out.trim().split("\n").filter(Boolean);
    if (files.length === 0) throw new Fail(`couldn't merge ${from}: ${(m.err || m.out).trim().split("\n")[0]}`);
    process.stderr.write(`${from} conflicts in ${files.join(", ")}. Fix them in ${into} and run driver commit, or driver update --abort. ${install === undefined ? "" : `After the commit, install there (${install}). `}${next}\n`);
    return 1;
  }
  out(`brought ${count} commit${count === "1" ? "" : "s"} of ${from} into bfw/${c.run}/main. ${next}\n`);
  if (install === undefined) return 0;
  const r = grouped(install, into, 900_000);
  if (r.status !== 0) process.stderr.write(`install failed after the update (${install}): ${tailOf(r)}\n`);
  return r.status === 0 ? 0 : 1;
}

type Step = { sha: string; subject: string; task?: string };

// What the run put on its integration branch, oldest first: a merge per task, and the lead's own
// commits. Merges of the main branch are left out, and a reverted task's merge and revert too.
function stepsOf(c: Ctx, board: Board): Step[] {
  const main = `bfw/${c.run}/main`;
  const log = mustGit(c.repo, "log", "--first-parent", "--reverse", "--format=%H%x09%P%x09%s", ...(board.base === undefined ? [main] : [`${board.base}..${main}`]));
  const steps: Step[] = [];
  for (const line of log.split("\n").filter(Boolean)) {
    const [sha = "", parents = "", ...rest] = line.split("\t");
    const subject = rest.join("\t");
    const merge = parents.includes(" ");
    const id = /^bfw: (?:merge|revert) ([a-z0-9-]+): /.exec(subject)?.[1];
    const t = board.tasks.find(x => x.id === id);
    if (t !== undefined && (merge || subject.startsWith("bfw: revert "))) {
      if (merge && t.reverted === undefined) steps.push({ sha, subject, task: t.id });
    } else if (!merge) steps.push({ sha, subject });
  }
  return steps;
}

// The run's result as branches by topic, for an owner who takes pull requests, not one big merge:
// each starts at the main branch and gets its tasks' changes, one commit a task. The lead's own
// commits (setup, acceptance tests, fixes) go only where a group names them, and those no group
// took are listed. Local branches only: pushing and opening pull requests is the lead's.
function split(c: Ctx): number {
  const board = needBoard(c);
  const raw = inputJson(c).groups;
  if (!Array.isArray(raw) || raw.length === 0) throw new Fail('split needs {"groups": [{"branch", "tasks": [ids], "commits": [shas]}]}');
  const steps = stepsOf(c, board);
  const names = (v: unknown, what: string): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some(x => typeof x !== "string")) throw new Fail(`${what} must be a list of strings`);
    return v as string[];
  };
  const taken = new Map<string, string>();
  const groups = raw.map(g => {
    const branch = String((g as { branch?: unknown } | null)?.branch ?? "");
    if (git(c.repo, "check-ref-format", "--branch", branch).code !== 0 || branch.startsWith("bfw/")) throw new Fail(`branch ${JSON.stringify(branch)}: give each group a branch name outside bfw/`);
    if (git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).code === 0) throw new Fail(`branch ${branch} already exists`);
    const shas = new Set<string>();
    for (const id of names(g.tasks, "tasks")) {
      task(board, id);
      const step = steps.find(x => x.task === id);
      if (step === undefined) throw new Fail(`${id} has no merge on bfw/${c.run}/main to take (not merged, reverted, or done by you: name your commits in "commits")`);
      shas.add(step.sha);
    }
    for (const x of names(g.commits, "commits")) {
      const sha = git(c.repo, "rev-parse", "--verify", "--quiet", `${x}^{commit}`).out.trim();
      if (!steps.some(y => y.sha === sha && y.task === undefined)) throw new Fail(`${x} isn't a commit of yours on bfw/${c.run}/main`);
      shas.add(sha);
    }
    if (shas.size === 0) throw new Fail(`${branch} has no tasks or commits`);
    for (const sha of shas) {
      if (taken.has(sha)) throw new Fail(`${steps.find(x => x.sha === sha)!.subject} is in both ${taken.get(sha)} and ${branch}`);
      taken.set(sha, branch);
    }
    return { branch, steps: steps.filter(x => shas.has(x.sha)) };
  });
  if (new Set(groups.map(g => g.branch)).size < groups.length) throw new Fail("two groups have the same branch");
  const onto = c.flags.onto ?? mainBranch(c);
  const start = onto === "" ? "" : git(c.repo, "rev-parse", "--verify", "--quiet", `${onto}^{commit}`).out.trim();
  if (start === "") throw new Fail(onto === "" ? "no main branch found: name where the branches start with --onto <ref>" : `no commit ${onto}`);

  let failed = 0;
  const made: string[] = [];
  const path = join(c.dir, "scratch", "_split"); // no name the lead can give a checkout of its own
  mkdirSync(dirname(path), { recursive: true });
  for (const g of groups) {
    if (existsSync(path)) removeScratch(c, path);
    mustGit(c.repo, "worktree", "add", "-q", "--detach", path, start);
    try {
      for (const x of g.steps) {
        const p = git(path, "cherry-pick", "--no-commit", ...(x.task === undefined ? [] : ["-m", "1"]), x.sha);
        if (p.code !== 0) {
          const files = git(path, "diff", "--name-only", "--diff-filter=U").out.trim().split("\n").filter(Boolean);
          throw new Fail(`${x.task ?? x.subject} doesn't apply on ${onto} by itself (${files.length > 0 ? `conflict in ${files.join(", ")}` : (p.err || p.out).trim().split("\n")[0]}): put it in one group with the tasks it builds on, or make this branch by hand`);
        }
        if (git(path, "diff", "--cached", "--quiet").code === 0) {
          out(`${g.branch}: ${x.task ?? x.subject} changes nothing on ${onto}, left out\n`);
          continue;
        }
        const t = board.tasks.find(y => y.id === x.task);
        if (t === undefined) mustGit(path, "commit", "-q", "--no-verify", "-C", x.sha);
        else mustGit(path, "commit", "-q", "--no-verify", "-m", t.title, ...(t.summary ? ["-m", t.summary] : []));
      }
      const tip = mustGit(path, "rev-parse", "HEAD");
      if (tip === start) throw new Fail(`nothing in it that ${onto} doesn't have`);
      mustGit(c.repo, "branch", "--no-track", g.branch, tip);
      made.push(`${g.branch}: ${g.steps.map(x => x.task ?? x.subject).join(", ")}`);
      out(`${g.branch} at ${tip.slice(0, 12)}: ${g.steps.map(x => x.task ?? x.subject).join(", ")}\n`);
      for (const t of board.tasks.filter(y => g.steps.some(x => x.task === y.id))) {
        const other = t.depends_on.map(d => steps.find(x => x.task === d)).find(x => x !== undefined && !g.steps.includes(x));
        if (other !== undefined) out(`  ${t.id} depends on ${other.task}, which is ${taken.has(other.sha) ? `in ${taken.get(other.sha)}: that one goes in first` : "in no group"}\n`);
      }
    } catch (err) {
      failed++;
      process.stderr.write(`${g.branch}: not made: ${(err as Error).message}\n`);
    }
  }
  if (existsSync(path)) removeScratch(c, path);
  if (made.length > 0) {
    const file = join(c.dir, "split.json");
    writeFileSync(file, `${JSON.stringify([...readSplit(c), ...made], null, 2)}\n`);
  }
  const rest = steps.filter(x => !taken.has(x.sha));
  // the run's own files, which its result needs but the owner's repo may not want
  const own = (x: Step) => x.task === undefined && mustGit(c.repo, "show", "--format=", "--name-only", x.sha).split("\n").every(f => JUDGED.test(f) || f === "BRUTE_FORCE_WALL.md");
  for (const x of rest) out(`in no group: ${x.sha.slice(0, 12)} ${x.subject}${own(x) ? " (only the run's own setup and acceptance tests)" : ""}\n`);
  if (made.length > 0) out("Check each branch by itself before you push it (driver scratch <name> --at <branch>): its tasks were only checked together with the others\n");
  return failed === 0 ? 0 : 1;
}

function readSplit(c: Ctx): string[] {
  const file = join(c.dir, "split.json");
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as string[]) : [];
}

function gate(c: Ctx): number {
  recoverMerge(c); // never a check of half a merge
  const into = join(c.dir, "worktrees", INTEGRATION);
  if (!existsSync(join(into, "scripts", "check.sh"))) throw new Fail(`no scripts/check.sh in ${into}`);
  const r = grouped("sh scripts/check.sh", into, 1_800_000);
  const tail = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-20).join("\n");
  out(`gate: ${r.status === 0 ? "pass" : "fail"}\n${tail}\n`);
  return r.status === 0 ? 0 : 1;
}

// ---------- sync, compare, offer ----------

const SYNC_ASK = "sync.ask"; // a sync for run to do; holds --from, or nothing
const SYNC_OPEN = "sync.json"; // a sync left in the integration worktree for the lead to fix

// The newest main branch, brought into the run: a long run otherwise builds and measures against
// the commit it started from while main moves on, and meets it all at once at the end.
function sync(c: Ctx, pos: string[]): number {
  needBoard(c);
  const word = pos[0];
  if (pos.length > 1 || (word !== undefined && !["resolve", "continue", "abort"].includes(word))) throw new Fail(`sync ${pos.join(" ")}: the only words after it are resolve, continue and abort`);
  const from = c.flags.from;
  if (from !== undefined && (word === "continue" || word === "abort")) throw new Fail(`sync ${word} takes no --from`);
  let lock: string;
  try {
    lock = claimRun(c);
  } catch (err) {
    if (word !== undefined) throw new Fail(`${(err as Error).message}: sync ${word} works in the integration worktree, so wait until it stops`);
    writeFileSync(join(c.dir, SYNC_ASK), from ?? "");
    return out("run is working: it syncs on its next pass, or when you start run again\n");
  }
  try {
    const open = join(c.dir, SYNC_OPEN);
    if (word === "continue" || word === "abort") {
      if (!existsSync(open)) throw new Fail(`no sync waits in the integration worktree`);
      if (word === "continue") return syncContinue(c, open);
      restoreTree(join(c.dir, "worktrees", INTEGRATION));
      rmSync(open);
      return out(`sync taken out: bfw/${c.run}/main is as it was\n`);
    }
    if (existsSync(open)) throw new Fail("a sync waits in the integration worktree already: sync continue, or sync abort");
    rmSync(join(c.dir, SYNC_ASK), { force: true });
    recoverMerge(c); // never a sync on top of half a merge
    return syncFrom(c, from, word === "resolve");
  } finally {
    unclaimRun(lock);
  }
}

// Only for a tree that was clean before what is now being taken out.
function restoreTree(into: string): void {
  if (git(into, "rev-parse", "--verify", "--quiet", "MERGE_HEAD").code === 0) git(into, "merge", "--abort");
  git(into, "restore", "--staged", "--worktree", "--", ".");
  git(into, "clean", "-dfq");
}

// leave: a conflict or a failed check stays in the integration worktree for the lead to fix.
function syncFrom(c: Ctx, from: string | undefined, leave: boolean): number {
  const into = join(c.dir, "worktrees", INTEGRATION);
  if (mustGit(into, "status", "--porcelain") !== "") throw new Fail(`the integration worktree ${into} has uncommitted changes: commit them (driver commit) or take them out first`);
  const main = newestMain(c, "--from", from);
  const sha = mustGit(c.repo, "rev-parse", `${main}^{commit}`);
  if (git(into, "merge-base", "--is-ancestor", sha, "HEAD").code === 0) {
    boardOp(c.dir, "synced", { sha });
    return out(`bfw/${c.run}/main already holds ${main} (${sha.slice(0, 12)})\n`);
  }
  const giveUp = (why: string) => {
    if (leave) writeFileSync(join(c.dir, SYNC_OPEN), `${JSON.stringify({ main, sha })}\n`);
    else restoreTree(into);
    process.stderr.write(`sync: ${why}\n${leave ? `It waits in ${into}: fix it there, then sync continue (or sync abort)` : `Nothing changed. sync resolve${from === undefined ? "" : ` --from ${from}`} leaves it in the integration worktree for you to fix`}\n`);
    return 1;
  };
  const m = git(into, "merge", "--no-ff", "--no-commit", sha);
  setAsideLeftovers(c, { id: "_sync" }, into);
  if (m.code !== 0) {
    const files = git(into, "diff", "--name-only", "--diff-filter=U").out.trim().split("\n").filter(Boolean);
    if (files.length === 0) {
      restoreTree(into);
      throw new Fail(`merging ${main} failed: ${(m.err || m.out).trim().split("\n")[0]}`);
    }
    return giveUp(`${main} (${sha.slice(0, 12)}) conflicts with the run's work in ${files.join(", ")}`);
  }
  const wrong = syncChecks(c, into);
  if (wrong.length > 0) return giveUp(`with ${main} (${sha.slice(0, 12)}) merged in,\n${wrong.map(w => `  ${w}\n`).join("")}`.trimEnd());
  return syncCommit(c, into, main, sha);
}

function syncContinue(c: Ctx, open: string): number {
  const into = join(c.dir, "worktrees", INTEGRATION);
  const { main, sha } = JSON.parse(readFileSync(open, "utf8")) as { main: string; sha: string };
  if (git(into, "rev-parse", "--verify", "--quiet", "MERGE_HEAD").out.trim() !== sha) throw new Fail(`the integration worktree no longer holds the merge of ${sha.slice(0, 12)}: sync abort, then sync again`);
  const marked = git(into, "diff", "--name-only", "--diff-filter=U", "-z").out.split("\0").filter(f => f !== "" && existsSync(join(into, f)) && /^(<{7}|>{7})( |$)/m.test(readFileSync(join(into, f), "utf8")));
  if (marked.length > 0) throw new Fail(`${marked.join(", ")} still ${marked.length > 1 ? "have" : "has"} conflict markers`);
  mustGit(into, "add", "-A");
  const wrong = syncChecks(c, into);
  if (wrong.length > 0) {
    process.stderr.write(`sync: with ${main} (${sha.slice(0, 12)}) merged in,\n${wrong.map(w => `  ${w}\n`).join("")}It still waits in ${into}\n`);
    return 1;
  }
  const code = syncCommit(c, into, main, sha);
  rmSync(open, { force: true });
  return code;
}

// What fails on the merged tree: all of it, not only the first, so the lead sees how far main and
// the run have drifted apart. A check's own changes to files are taken out again.
function syncChecks(c: Ctx, into: string): string[] {
  const board = needBoard(c);
  const wrong: string[] = [];
  if (board.install !== undefined) {
    const r = grouped(board.install, into, 900_000);
    if (r.status !== 0) return [`install failed (${board.install}): ${tailOf(r)}`];
  }
  const seen = new Set<string>();
  let passed = "";
  for (const t of board.tasks) {
    if (t.state !== "merged" || t.reverted !== undefined || t.backend === "subagent" || seen.has(t.done_check)) continue;
    seen.add(t.done_check);
    const r = grouped(passed === "" ? t.done_check : withoutShared(t.done_check, passed), into, 600_000);
    if (r.status === 0) passed = t.done_check;
    else wrong.push(`${t.id}'s done_check fails (${r.error ? "timed out" : `exit ${r.status}`}): ${tailOf(r)}`);
  }
  if (board.merge_check !== undefined) {
    const r = grouped(board.merge_check, into, 900_000);
    if (r.status !== 0) wrong.push(`merge_check fails (${r.error ? "timed out" : `exit ${r.status}`}): ${tailOf(r)}`);
  }
  const changed = [...mustGit(into, "diff", "--name-only").split("\n"), ...mustGit(into, "ls-files", "--others", "--exclude-standard").split("\n")].filter(Boolean);
  if (changed.length > 0) {
    git(into, "restore", "--worktree", "--", ".");
    git(into, "clean", "-dfq");
    wrong.push(`install or a check changed files: ${changed.slice(0, 5).join(", ")}`);
  }
  return wrong;
}

function syncCommit(c: Ctx, into: string, main: string, sha: string): number {
  mustGit(into, "commit", "-q", "-m", `bfw: bring in ${main} (${sha.slice(0, 12)})`);
  boardOp(c.dir, "synced", { sha });
  out(`bfw/${c.run}/main now holds ${main} (${sha.slice(0, 12)}), and every merged task's check passes on it. Measurements from before it are out of date\n`);
  if (hasCloud(c)) {
    // cloud tasks start from origin's copy
    const p = pushIntegration(c);
    if (p !== undefined) {
      process.stderr.write(`pushing bfw/${c.run}/main failed: ${p}\nPush it before the next cloud task starts\n`);
      return 1;
    }
  }
  return 0;
}

// One command on two builds, by turns: a machine's speed drifts through the day, so numbers taken
// at different times don't compare. Which side goes first alternates too.
function compare(c: Ctx, pos: string[]): number {
  const board = needBoard(c);
  if (pos.length > 0) throw new Fail(`compare takes no ${pos[0]}: name the two sides with --a and --b`);
  const cmd = (c.flags.command ?? "").trim();
  if (cmd === "") throw new Fail("compare needs --command <what to run on each build>");
  const pairs = Number(c.flags.pairs ?? 10);
  if (!Number.isInteger(pairs) || pairs < MIN_PAIRS || pairs > 200) throw new Fail(`--pairs must be a whole number from ${MIN_PAIRS} (fewer can't tell a difference from noise) to 200`);
  const read = c.flags.read ?? "time";
  if (read !== "time" && read !== "number") throw new Fail("--read is time or number");
  const better = c.flags.better ?? "less";
  if (better !== "less" && better !== "more") throw new Fail("--better is less or more");
  const sec = Number(c.flags["timeout-sec"] ?? 600);
  if (!(sec > 0)) throw new Fail("--timeout-sec must be a number of seconds");
  const made: string[] = [];
  const side = (which: "a" | "b", ref: string) => {
    const named = join(c.dir, "scratch", ref);
    if (RUN_ID.test(ref) && existsSync(named)) return { ref: `scratch checkout ${ref}`, path: named, sha: mustGit(named, "rev-parse", "HEAD"), ready: true };
    // the same length for both: where a program lies can change how fast it runs
    const path = join(c.dir, "scratch", `compare-${process.pid}-${which}`);
    made.push(path);
    return { ref, path, sha: addScratch(c, path, ref), ready: false };
  };
  try {
    const a = side("a", c.flags.a ?? mainCommit(c, board));
    const b = side("b", c.flags.b ?? `bfw/${c.run}/main`);
    for (const s of [a, b]) {
      if (s.ready) continue;
      for (const step of [board.install, c.flags.build]) {
        if (step === undefined) continue;
        const r = grouped(step, s.path, 1_800_000);
        if (r.status !== 0) throw new Fail(`building ${s.ref} (${s.sha.slice(0, 12)}) failed (${step}): ${tailOf(r)}`);
      }
    }
    const once = (s: typeof a): number => {
      const t0 = performance.now();
      const r = grouped(cmd, s.path, sec * 1000);
      const ms = performance.now() - t0;
      if (r.status !== 0) throw new Fail(`the command failed on ${s.ref} (${s.sha.slice(0, 12)}) (${r.error ? "timed out" : `exit ${r.status}`}): ${tailOf(r)}`);
      if (read === "time") return ms;
      const n = lastNumber(r.stdout ?? "");
      if (n === undefined || n <= 0) throw new Fail(`the command on ${s.ref} printed ${n === undefined ? "no number" : `${n}`}; compare needs one above 0: ${tailOf(r)}`);
      return n;
    };
    const got: { a: number[]; b: number[] } = { a: [], b: [] };
    // one of each first, not counted: it fills caches for both
    once(a);
    once(b);
    for (let i = 0; i < pairs; i++) {
      for (const which of i % 2 === 0 ? (["a", "b"] as const) : (["b", "a"] as const)) got[which].push(once(which === "a" ? a : b));
    }
    const v = verdict(got.a, got.b);
    const unit = read === "time" ? " ms" : "";
    const show = (x: number) => `${Number(x.toPrecision(4))}${unit}`;
    const by = (ratio: number) => `${Math.abs((ratio - 1) * 100).toFixed(1)}% ${ratio < 1 ? "less" : "more"}`;
    appendFileSync(join(c.dir, "measures.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), command: cmd, read, better, a: { ref: a.ref, sha: a.sha, median: v.a, values: got.a }, b: { ref: b.ref, sha: b.sha, median: v.b, values: got.b }, ratio: v.ratio, low: v.low, high: v.high, real: v.real })}\n`);
    out(`a: ${a.ref} (${a.sha.slice(0, 12)}): ${show(v.a)}\nb: ${b.ref} (${b.sha.slice(0, 12)}): ${show(v.b)}\n${pairs} pairs by turns, the middle value of each\n`);
    if (v.real) out(`real: b is ${v.ratio < 1 === (better === "less") ? "better" : "worse"}, ${by(v.ratio)} than a (95% range: ${by(v.low)} to ${by(v.high)})\n`);
    else out(`noise: no difference shown. b could be anywhere from ${by(v.low)} to ${by(v.high)} than a; more --pairs narrows that\n`);
    const busy = needBoard(c).tasks.filter(t => t.state === "running" && t.backend === "local").length;
    if (busy > 0) out(`${busy} local worker${busy > 1 ? "s were" : " was"} running here: that adds noise, so a small difference may be missed\n`);
    return 0;
  } finally {
    for (const p of made) removeScratch(c, p);
  }
}

// A branch with only the merged tasks the lead picks, on the newest main branch, so the user can
// take them while the run goes on. It is put together and checked in a throwaway checkout, and
// exists only once its checks pass there. A later sync brings it back once it is merged.
function offer(c: Ctx, pos: string[]): number {
  const board = needBoard(c);
  const [name = "", list = ""] = pos;
  if (!RUN_ID.test(name)) throw new Fail(`offer name ${JSON.stringify(name)}: use a-z, 0-9 and -`);
  if (pos.length !== 2) throw new Fail("offer needs a name and the tasks, as one list: offer <name> <a,b>");
  const branch = `bfw/${c.run}/offer-${name}`;
  if (git(c.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).code === 0) throw new Fail(`${branch} exists: pick another name`);
  const chosen = ids(list, "the tasks").map(id => task(board, id));
  const picked = new Set(chosen.map(t => t.id));
  const own = c.flags.with === undefined ? [] : ids(c.flags.with, "--with");
  const line = mustGit(c.repo, "rev-list", "--first-parent", "--reverse", `bfw/${c.run}/main`).split("\n");
  const picks: Array<{ sha: string; t?: Task }> = [];
  for (const t of chosen) {
    if (t.state !== "merged" || t.reverted !== undefined) throw new Fail(`${t.id} is ${t.reverted === undefined ? t.state : "reverted"}; only a merged task is offered`);
    for (const d of t.depends_on) {
      const dep = task(board, d);
      if (picked.has(d)) continue;
      if (dep.offered === undefined) throw new Fail(`${t.id} builds on ${d}: offer them together, or ${d} first`);
      out(`${t.id} builds on ${d}, offered on ${dep.offered}: the checks tell whether the main branch has it yet\n`);
    }
    const sha = mergeOf(c, t);
    if (sha !== undefined) picks.push({ sha, t });
    else if (own.length === 0) throw new Fail(`${t.id} has no merge commit (you did its work yourself, or it changed nothing): name your own commits with --with`);
  }
  for (const x of own) {
    const sha = git(c.repo, "rev-parse", "--verify", "--quiet", `${x}^{commit}`).out.trim();
    if (sha === "" || !line.includes(sha)) throw new Fail(`--with ${x} isn't one of your commits on bfw/${c.run}/main`);
    if (git(c.repo, "rev-parse", "--verify", "--quiet", `${sha}^2`).code === 0) throw new Fail(`--with ${x} is a merge: name the task, or your own commit`);
    picks.push({ sha });
  }
  picks.sort((x, y) => line.indexOf(x.sha) - line.indexOf(y.sha));
  const onto = newestMain(c, "--onto", c.flags.onto);

  const path = join(c.dir, "scratch", `offer-${process.pid}`);
  try {
    addScratch(c, path, onto);
    let commits = 0;
    for (const p of picks) {
      const what = p.t?.id ?? p.sha.slice(0, 12);
      const r = git(path, "cherry-pick", "--no-commit", ...(p.t === undefined ? [] : ["-m", "1"]), p.sha);
      if (r.code !== 0) {
        const files = git(path, "diff", "--name-only", "--diff-filter=U").out.trim().split("\n").filter(Boolean);
        const others = board.tasks.filter(o => o.state === "merged" && !picked.has(o.id) && files.some(f => o.files.some(g => matchesGlob(f, g.replace(/^\.\//, ""))))).map(o => o.id);
        throw new Fail(`${what} doesn't apply to ${onto} on its own: a conflict in ${files.join(", ") || (r.err || r.out).trim().split("\n")[0]}.${others.length > 0 ? ` ${others.join(", ")} also changed that: offer them together, or` : ""} sync first and try again`);
      }
      if (git(path, "diff", "--cached", "--quiet").code === 0) {
        out(`${what}: ${onto} has it already\n`);
        continue;
      }
      if (p.t === undefined) mustGit(path, "commit", "-q", "-C", p.sha);
      else {
        // for the main branch's history: the task's title, and what its worker concluded
        const body = [p.t.summary ?? "", ...(p.t.checks ?? []).map(x => `- ${x}`)].filter(Boolean).join("\n");
        mustGit(path, "commit", "-q", "-m", p.t.title, ...(body ? ["-m", body] : []));
      }
      commits++;
    }
    if (commits === 0) throw new Fail(`nothing to offer: ${onto} has all of it already`);
    const sha = mustGit(path, "rev-parse", "HEAD");
    for (const [what, cmd] of [["install", board.install], ...chosen.map(t => [`${t.id}'s done_check`, t.done_check]), ["merge_check", board.merge_check]] as Array<[string, string | undefined]>) {
      if (cmd === undefined) continue;
      const r = grouped(cmd, path, 900_000);
      if (r.status !== 0) throw new Fail(`${what} fails on ${onto} with only these tasks (${r.error ? "timed out" : `exit ${r.status}`}): ${tailOf(r)}\nNo branch was made. If it needs a test or a fix of yours, name that commit with --with; if it needs another task, offer them together`);
    }
    const b = ledger(c, "plan", "branch", "--repo", c.repo, "--name", branch);
    mustGit(c.repo, "branch", "--no-track", branch, sha);
    // cleanup deletes the branch once it is merged there, and refuses before
    mustGit(c.repo, "branch", `--set-upstream-to=${onto}`, branch);
    ledger(c, "live", b);
    boardOp(c.dir, "offered", { ids: chosen.map(t => t.id), branch });
    out(`${branch} at ${sha.slice(0, 12)}: ${chosen.map(t => t.id).join(", ")} on ${onto}, ${commits} commit${commits > 1 ? "s" : ""}, checks passed\n`);
    return out("It is only here: pushing it, or a pull request from it, takes the user's yes. Once it is merged, sync brings it back into the run\n");
  } finally {
    removeScratch(c, path);
  }
}

// ---------- helpers ----------

// The build output merges set aside in .bfw/<run>/leftovers/: what a build recreates (the
// rebuildable names the ledger's cleanup goes by, in any folder of a file's path) is deleted;
// anything else is kept and named, for the lead to look at.
function clearLeftovers(c: Ctx): void {
  const dir = join(c.dir, "leftovers");
  if (!existsSync(dir)) return;
  const names = new Set([...REBUILDABLE, ...repoRebuildable(c.repo)]);
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => !e.isDirectory()).map(e => relative(dir, join(e.parentPath, e.name)));
  // the first part of a path is the task the merge set it aside for
  const rebuildable = (f: string) => f.split("/").slice(1).some(p => names.has(p));
  const kept = files.filter(f => !rebuildable(f));
  for (const f of files) if (rebuildable(f)) rmSync(join(dir, f), { force: true });
  pruneEmpty(dir);
  const deleted = files.length - kept.length;
  if (deleted > 0) out(`leftovers: deleted ${deleted} file${deleted === 1 ? "" : "s"} of build output that merges set aside\n`);
  if (kept.length > 0) out(`leftovers: kept ${kept.length} that ${kept.length === 1 ? "isn't" : "aren't"} rebuildable, for you to look at: ${kept.slice(0, 5).map(f => join(dir, f)).join(", ")}${kept.length > 5 ? ", …" : ""}\n`);
}

// Removes the empty folders under dir, and dir itself if it ends up empty.
function pruneEmpty(dir: string): boolean {
  for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) pruneEmpty(join(dir, e.name));
  if (readdirSync(dir).length > 0) return false;
  rmdirSync(dir);
  return true;
}

const LOCKFILE = /(^|\/)(pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|deno\.lock|Cargo\.lock|go\.sum|poetry\.lock|uv\.lock|Pipfile\.lock|Gemfile\.lock|composer\.lock|mix\.lock|flake\.lock)$/;

const round2 = (n: number) => Math.round(n * 100) / 100;

// The integration worktree was clean before the merge, and the merge staged all it brings, so a
// file untracked and not ignored now is one the old .gitignore hid and the merged one doesn't:
// output an earlier build left there (dist/, say). It would fail the check (a formatter reads
// it) or block the merge as the check's own change, so it goes to .bfw/<run>/leftovers/<task>/.
function setAsideLeftovers(c: Ctx, t: { id: string }, into: string): void {
  const stray = git(into, "ls-files", "--others", "--exclude-standard", "-z").out.split("\0").filter(Boolean);
  if (stray.length === 0) return;
  const aside = join(c.dir, "leftovers", t.id);
  for (const f of stray) {
    mkdirSync(dirname(join(aside, f)), { recursive: true });
    renameSync(join(into, f), join(aside, f));
  }
  out(`${t.id}: set aside ${stray.length} file${stray.length === 1 ? "" : "s"} an earlier build left in the integration worktree, which its .gitignore no longer hides, in ${aside}: ${stray.slice(0, 5).join(", ")}${stray.length > 5 ? ", …" : ""}\n`);
}

// Runs a shell command in its own process group, and stops the group when the command ends or
// times out: servers a check starts (wrangler, a browser) don't outlive it, and the call doesn't
// wait for them to let go of its output.
// The shell's own stderr goes to /dev/null, so its job notices ("[1]+ Done") don't end up in a
// block's reason; the command's stderr is kept.
// setsid where there is one (Linux): dash's set -m without a terminal turns job control off, so
// the command would share this shell's group and the kills below would miss what it started.
const GROUP_SH = `exec 3>&2 2>/dev/null
trap 'kill -TERM -$p 2>/dev/null; sleep 1; kill -KILL -$p 2>/dev/null; exit 143' TERM INT
if command -v setsid >/dev/null 2>&1; then
  setsid sh -c "$1" 2>&3 &
else
  set -m
  sh -c "$1" 2>&3 &
fi
p=$!
[ -n "$2" ] && echo $p > "$2"
wait $p
s=$?
if kill -0 -$p 2>/dev/null; then kill -TERM -$p 2>/dev/null; sleep 1; kill -KILL -$p 2>/dev/null; fi
exit $s`;

function grouped(cmd: string, cwd: string, timeout: number) {
  return groupedIn(cmd, cwd, timeout, "");
}

// The same, with the group's id kept in a file while it runs, so a later driver can stop it if
// this one is killed.
function groupedIn(cmd: string, cwd: string, timeout: number, pidFile: string) {
  return spawnSync("sh", ["-c", GROUP_SH, "sh", cmd, pidFile], { cwd, encoding: "utf8", timeout, maxBuffer: 64 * 1024 * 1024 });
}

function tailOf(r: { stdout?: string | null; stderr?: string | null }): string {
  return `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-5).join(" / ");
}

function briefFor(board: Board, t: Task, branch: string, template: string, here: string, approved = ""): string {
  const list = (xs: string[]) => (xs.length ? xs.map(x => `- ${x}`).join("\n") : "- (none)");
  const fill: Record<string, string> = {
    ID: t.id,
    TITLE: t.title,
    BRIEF: t.brief === undefined ? "" : `${t.brief.trim()}\n\n`,
    RUN: board.run,
    BRANCH: branch,
    GOAL: board.spec.goal,
    FOCUS: board.spec.focus === undefined ? "" : `What this run goes for, which decides what is worth doing: ${board.spec.focus.trim()}\n\n`,
    DONE: list(board.spec.stop === undefined ? board.spec.done : [...board.spec.done, board.spec.stop]),
    OUT_OF_SCOPE: list(board.spec.out_of_scope),
    FILES: t.files.map(f => `\`${f}\``).join(", "),
    DONE_CHECK: t.done_check,
    BASE: `bfw/${board.run}/main`,
    APPROVED: approved === "" ? "" : `What the user approved for this run, as the lead session recorded it: ${approved}\n\n`,
    WORKING_HERE: here === "" ? "" : `## Working in this repo\n\nFrom the repo's BRUTE_FORCE_WALL.md:\n\n${here}\n`,
  };
  return readFileSync(template, "utf8").replace(/\{\{([A-Z_]+)\}\}/g, (m, k: string) => fill[k] ?? m);
}

// The stream's last result event, if the worker got that far.
function resultOf(file: string): Record<string, unknown> | undefined {
  if (!existsSync(file)) return undefined;
  let found: Record<string, unknown> | undefined;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.includes('"result"')) continue;
    try {
      const e = JSON.parse(line);
      if (e?.type === "result") found = e;
    } catch {
      // a line still being written
    }
  }
  return found;
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

// The task's live or planned ledger records: its worktree, branch, Claude data and worker.
function taskRecords(c: Ctx, t: Task): Array<{ id: string; kind: string; pid?: string }> {
  const path = join(c.dir, "worktrees", t.id);
  const recs = JSON.parse(runLedger(c, "list", "--json").out || "[]") as Array<Record<string, string>>;
  return recs
    .filter(r => r.state === "live" || r.state === "planned" || (r.state === "kept" && (r.kept_by === "cleanup" || r.kept_by === "owner")))
    .filter(r => (r.kind === "worktree" && r.path === path) || ((r.kind === "branch" || r.kind === "remote-branch") && r.name === (t.branch ?? `bfw/${c.run}/${t.id}`)) || (r.kind === "claude-data" && r.path === path) || ((r.kind === "process" || r.kind === "cloud-session") && r.task === t.id))
    .map(r => ({ id: r.id!, kind: r.kind!, pid: r.pid === undefined ? undefined : String(r.pid) }));
}

function readLedger(c: Ctx): Array<Record<string, string>> {
  return JSON.parse(runLedger(c, "list", "--json").out || "[]") as Array<Record<string, string>>;
}

function ledger(c: Ctx, ...args: string[]): string {
  const r = runLedger(c, ...args);
  if (r.code !== 0) throw new Fail(`ledger ${args[0]}: ${r.err.trim()}`);
  return r.out.trim();
}

function runLedger(c: Ctx, ...args: string[]) {
  const r = spawnSync(process.execPath, [LEDGER, ...args, "--dir", c.dir], { cwd: c.repo, encoding: "utf8" });
  return { code: r.status ?? 1, out: r.stdout ?? "", err: r.stderr ?? "" };
}

function needBoard(c: Ctx): Board {
  const b = readBoard(c.dir);
  if (b === undefined) throw new Fail(`no board in ${c.dir}: run init first`);
  return b;
}

function task(board: Board, id: string | undefined): Task {
  const t = board.tasks.find(x => x.id === id);
  if (t === undefined) throw new Fail(`no task ${JSON.stringify(id)}`);
  return t;
}

// The command's input: the file --in names, else stdin. With --in the command has no redirect,
// so a sandbox exclusion for the driver can match it (a redirect keeps a command sandboxed).
// The path is relative to the repo root, wherever the driver runs.
function input(c: Ctx): string {
  if (c.flags.in === undefined) return readFileSync(0, "utf8");
  try {
    return readFileSync(resolve(c.repo, c.flags.in), "utf8");
  } catch (err) {
    throw new Fail(`can't read --in ${c.flags.in}: ${(err as Error).message.split("\n")[0]}`);
  }
}

function inputJson(c: Ctx): Record<string, unknown> {
  const raw = input(c).trim();
  try {
    const v = JSON.parse(raw || "{}");
    if (typeof v === "object" && v !== null && !Array.isArray(v)) return v;
  } catch {
    // fall through
  }
  throw new Fail("the input (stdin or --in) must be a JSON object");
}

function git(cwd: string, ...args: string[]) {
  // past spawnSync's 1 MiB default, output is cut and the call fails as if git had
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status ?? 1, out: r.stdout ?? "", err: r.stderr ?? "" };
}

function mustGit(cwd: string, ...args: string[]): string {
  const r = git(cwd, ...args);
  if (r.code !== 0) throw new Fail(`git ${args.join(" ")}: ${r.err.trim()}`);
  return r.out.trim();
}

function out(text: string): number {
  writeSync(1, text);
  return 0;
}

if (import.meta.main) {
  const failed = (err: unknown) => {
    process.stderr.write(`${err instanceof Fail ? err.message : `driver: ${(err as Error)?.message ?? err}`}\n`);
    process.exitCode = 1;
  };
  try {
    Promise.resolve(main(process.argv.slice(2))).then(code => {
      process.exitCode = code;
    }, failed);
  } catch (err) {
    failed(err);
  }
}
