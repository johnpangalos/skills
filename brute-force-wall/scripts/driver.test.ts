// The local driver, against temp git repos and a fake `claude`:
// `node --test "brute-force-wall/scripts/*.test.ts"`, from the repo root.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { JUDGED } from "./board.ts";

const DRIVER = new URL("./driver.ts", import.meta.url).pathname;
const BOARD = new URL("./board.ts", import.meta.url).pathname;
const LEDGER = new URL("./ledger.ts", import.meta.url).pathname;
const RUNNER = new URL("./runner.ts", import.meta.url).pathname;
const PS = spawnSync("ps", ["-o", "pid=", "-p", String(process.pid)]).status === 0;
const roots: string[] = [];
after(() => {
  for (const r of roots) {
    // Stop any fake worker still sleeping, with what it started: each leads its own process
    // group, and its pid is on the board. (pkill can't see them in the sandbox, which blocks ps.)
    const board = join(r, "repo", ".bfw", "r1", "board.json");
    const workers = existsSync(board) ? (JSON.parse(readFileSync(board, "utf8")).tasks as Array<{ worker?: string }>).map(t => Number(t.worker)).filter(n => n > 0) : [];
    for (const pid of workers) {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        // already gone
      }
    }
    rmSync(r, { recursive: true, force: true });
  }
});

const APPROVED = "a two-hour run with two runners, at most $20";

type Run = { code: number | null; out: string; err: string };

// The fake worker. Its behaviour for a task comes from $BFW_FAKE_DIR/<task>: a mode word.
//   done      writes <task>/done.txt, commits, reports done with the head sha
//   wrongsha  as done, but reports another sha
//   readme    writes README differently, commits, reports done
//   noreport  exits without a result event
//   sleep     sleeps 30 s first
//   blocked   reports blocked
//   nocommit  commits nothing, reports done with the base sha
//   moved     as done, then commits again and moves its head back to the reported commit
//   child     starts a 60 s child, records its pid in $BFW_FAKE_DIR/child.pid, sleeps 30 s
//   bgdone    starts a 60 s child as child does, then as done: the child outlives the worker
//   nosession as done, but its stream has no session id, so it can't be resumed
// It records the done check it was passed in $BFW_FAKE_DIR/<task>.done-check.
const FAKE = `#!/bin/sh
if [ "$1" = auth ]; then [ -e "$BFW_FAKE_DIR/signed-out" ] && { echo '{"loggedIn": false}'; exit 1; }; echo '{"loggedIn": true}'; exit 0; fi
printf '%s\\n' "$*" >> "$BFW_FAKE_DIR/calls.log"
if [ "$1" = -p ] && case " $* " in *" --cloud "*) true;; *) false;; esac; then
  if [ "$(cat "$BFW_FAKE_DIR/cloud" 2>/dev/null)" = sendfail ]; then echo "not signed in" >&2; exit 1; fi
  if [ "$(cat "$BFW_FAKE_DIR/cloud" 2>/dev/null)" = slow ]; then sleep 2; fi
  if [ "$(cat "$BFW_FAKE_DIR/cloud" 2>/dev/null)" = hang ]; then echo "Sent to cloud session."; exec sleep 30; fi
  echo "Sent to cloud session."
  exit 0
fi
if [ "$1" = --cloud ]; then
  # like the real CLI: a cloud start needs a terminal
  [ -t 1 ] || { echo "Error: --cloud requires an interactive terminal." >&2; exit 1; }
  cloud=$(cat "$BFW_FAKE_DIR/cloud" 2>/dev/null || echo ok)
  [ "$cloud" = fail ] && { echo "Error: not signed in to claude.ai" >&2; exit 1; }
  [ "$cloud" = garbled ] && { echo "Something else entirely"; exit 0; }
  [ "$cloud" = trust ] && { echo "Trust this folder?"; echo "Yes, I trust this folder"; sleep 30; exit 1; }
  printf '\\033[1mCreated cloud session: Bfw test\\033[0m\\r\\nView: https://claude.ai/code/session_01fake%s?from=cli&m=0\\r\\nResume with: claude --teleport session_01fake%s\\r\\n' "$$" "$$"
  exit 0
fi
echo "memory=$CLAUDE_CODE_DISABLE_AUTO_MEMORY claudecode=$CLAUDECODE" >> "$BFW_FAKE_DIR/env.log"
[ "$1" = purge ] && exit 0
if [ -n "$BFW_REVIEW" ]; then
  # its prompt is on stdin: kept in the log with the call
  cat >> "$BFW_FAKE_DIR/calls.log"
  # a reviewer: $BFW_FAKE_DIR/<task>.review holds one verdict per review, comma-separated
  # (pass, fix, fixobj, garbled, noreport, sleep, overbudget, away: moves its checkout away, then fix); past the list, pass
  n=$(cat "$BFW_FAKE_DIR/$BFW_REVIEW.review-n" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "$BFW_FAKE_DIR/$BFW_REVIEW.review-n"
  rmode=$(awk -F, -v n=$n '{print $n}' "$BFW_FAKE_DIR/$BFW_REVIEW.review" 2>/dev/null); [ -n "$rmode" ] || rmode=pass
  echo '{"type":"system","subtype":"init","session_id":"review"}'
  [ "$rmode" = sleep ] && sleep 30 && rmode=pass
  [ "$rmode" = noreport ] && exit 1
  [ "$rmode" = overbudget ] && { echo '{"type":"result","subtype":"error_max_budget_usd","total_cost_usd":2.01}'; exit 1; }
  [ "$rmode" = away ] && mv "$PWD" "$BFW_FAKE_DIR/moved" && rmode=fix
  # it may write where it runs, and leave something running
  pwd >> "$BFW_FAKE_DIR/review-cwd.log"; echo "task=$BFW_TASK check=$BFW_DONE_CHECK" >> "$BFW_FAKE_DIR/review-env.log"
  echo scribble > review-scratch.txt; echo broken >> README
  "$BFW_NODE" -e 'const [m, task] = process.argv.slice(1); const fence = String.fromCharCode(96).repeat(3); const v = m === "fix" ? {verdict: "fix", findings: [task + " misses the edge case"]} : m === "fixobj" ? {verdict: "fix", findings: [{where: task + "/done.txt:1", why: "says ok, should say done"}]} : {verdict: "pass", findings: []}; const text = m === "garbled" ? "Looks fine to me." : "Reviewed.\\n\\n" + fence + "bfw-review\\n" + JSON.stringify(v) + "\\n" + fence; console.log(JSON.stringify({type: "result", subtype: "success", total_cost_usd: 0.01, result: text}))' "$rmode" "$BFW_REVIEW"
  exit 0
fi
mode=$(cat "$BFW_FAKE_DIR/$BFW_TASK" 2>/dev/null || echo done)
printf '%s\\n' "$BFW_DONE_CHECK" >> "$BFW_FAKE_DIR/$BFW_TASK.done-check"
[ "$mode" = nosession ] && mode=done || echo "{\\"type\\":\\"system\\",\\"subtype\\":\\"init\\",\\"session_id\\":\\"sess-$BFW_TASK-$$\\"}"
[ "$mode" = slow ] && sleep 1 && mode=done
[ "$mode" = sleep ] && sleep 30 && mode=done
[ "$mode" = noreport ] && exit 1
if [ "$mode" = child ]; then sleep 60 & echo $! > "$BFW_FAKE_DIR/child.pid"; sleep 30; exit 0; fi
if [ "$mode" = bgdone ]; then sleep 60 & echo $! > "$BFW_FAKE_DIR/child.pid"; mode=done; fi
if [ "$mode" = nocommit ]; then :; elif [ "$mode" = readme ]; then echo "from $BFW_TASK" > README; elif [ "$mode" = script ]; then sh "$BFW_FAKE_DIR/$BFW_TASK.sh" >/dev/null 2>&1; else mkdir -p "$BFW_TASK" && echo ok > "$BFW_TASK/done.txt"; fi
git add -A >/dev/null && git commit -qm "$BFW_TASK" >/dev/null
sha=$(git rev-parse HEAD)
if [ "$mode" = moved ]; then echo sneaky > extra.txt && git add -A && git commit -qm extra && git checkout -q --detach "$sha"; fi
[ "$mode" = wrongsha ] && sha=0000000000000000000000000000000000000000
status=done; [ "$mode" = blocked ] && status=blocked
"$BFW_NODE" -e 'const [status, task, sha] = process.argv.slice(1); const fence = String.fromCharCode(96).repeat(3); const report = JSON.stringify({status, summary: task + " done", verified_sha: sha, checks: [], left_running: []}); console.log(JSON.stringify({type: "result", subtype: "success", total_cost_usd: 0.05, result: "Did it.\\n\\n" + fence + "bfw-report\\n" + report + "\\n" + fence}))' "$status" "$BFW_TASK" "$sha"
`;

function sh(cwd: string, ...argv: string[]): string {
  const r = spawnSync(argv[0]!, argv.slice(1), { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `${argv.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

function setUp({ ignored = true } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "bfw-driver-")));
  roots.push(root);
  const repo = join(root, "repo");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  sh(repo, "git", "init", "-q", "-b", "main");
  sh(repo, "git", "config", "user.email", "t@example.invalid");
  sh(repo, "git", "config", "user.name", "t");
  writeFileSync(join(repo, "README"), "hello\n");
  if (ignored) writeFileSync(join(repo, ".gitignore"), ".bfw/\n");
  writeFileSync(join(repo, "scripts", "check.sh"), "#!/bin/sh\ntest ! -f broken\n");
  chmodSync(join(repo, "scripts", "check.sh"), 0o755);
  sh(repo, "git", "add", "-A");
  sh(repo, "git", "commit", "-qm", "init");
  const fakes = join(root, "fakes");
  mkdirSync(fakes);
  const claude = join(root, "claude");
  writeFileSync(claude, FAKE);
  chmodSync(claude, 0o755);
  const dir = join(repo, ".bfw", "r1");
  const { SANDBOX_RUNTIME: _sandboxed, ...outer } = process.env
  const env: NodeJS.ProcessEnv = { ...outer, BFW_NODE: process.execPath, BFW_CLAUDE: claude, BFW_FAKE_DIR: fakes, BFW_GRACE_MS: "300", BFW_CLAUDE_TMP: join(root, "ctmp") };
  const run = (args: string[], input = "", extra: NodeJS.ProcessEnv = {}): Run => {
    // a hang fails the test instead of the whole suite
    const r = spawnSync(process.execPath, [DRIVER, ...args, "--dir", dir], { cwd: repo, input, encoding: "utf8", env: { ...env, ...extra }, timeout: 180_000, killSignal: "SIGKILL" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const ok = (args: string[], input = "") => {
    const r = run(args, input);
    assert.equal(r.code, 0, `${args.join(" ")}: ${r.err}${r.out}`);
    return r;
  };
  const board = () => JSON.parse(readFileSync(join(dir, "board.json"), "utf8"));
  const task = (id: string) => board().tasks.find((t: { id: string }) => t.id === id);
  const ledger = () => {
    const r = spawnSync(process.execPath, [LEDGER, "list", "--json", "--dir", dir], { encoding: "utf8" });
    return JSON.parse(r.stdout) as Array<Record<string, string>>;
  };
  const mode = (id: string, m: string) => writeFileSync(join(fakes, id), m);
  const integration = join(dir, "worktrees", "_integration");
  return { root, repo, dir, run, ok, board, task, ledger, mode, fakes, integration, env };
}

const spec = JSON.stringify({ goal: "two features", done: ["both there"], out_of_scope: [], budget_usd: 5 });
const tasks = (...ids: string[]) => JSON.stringify({ tasks: ids.map(id => ({ id, title: id, files: [`${id}/**`], depends_on: [], done_check: `test -f ${id}/done.txt`, backend: "local", model: "haiku", budget_usd: 1 })) });

function initialised() {
  const s = setUp();
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  return s;
}

async function settle(s: ReturnType<typeof setUp>, ids: string[]) {
  for (let i = 0; i < 100; i++) {
    s.ok(["poll"]);
    if (ids.every(id => s.task(id).state !== "running")) return;
    await new Promise(r => setTimeout(r, 100));
  }
  assert.fail(`still running: ${ids.filter(id => s.task(id).state === "running")}`);
}

const callsLog = (s: { fakes: string }) => (existsSync(join(s.fakes, "calls.log")) ? readFileSync(join(s.fakes, "calls.log"), "utf8") : "");

// ---------- D1 ----------

test("D1 init refuses a repo where .bfw/ isn't ignored", () => {
  const s = setUp({ ignored: false });
  const r = s.run(["init", "--run", "r1", "--base", "main"], spec);
  assert.equal(r.code, 1);
  assert.match(r.err, /ignored/);
  assert.ok(!existsSync(join(s.dir, "board.json")));
});

test("D1 init makes the integration branch and worktree through the ledger, and names the current run", () => {
  const s = initialised();
  assert.equal(sh(s.repo, "git", "rev-parse", "bfw/r1/main"), sh(s.repo, "git", "rev-parse", "main"));
  assert.equal(sh(s.integration, "git", "branch", "--show-current"), "bfw/r1/main");
  assert.equal(readFileSync(join(s.repo, ".bfw", "current"), "utf8").trim(), "r1");
  assert.equal(s.board().spec.goal, "two features");
  const kinds = s.ledger().map(r => `${r.kind}:${r.state}`).sort();
  assert.deepEqual(kinds, ["branch:live", "worktree:live"]);
  assert.equal(s.run(["init", "--run", "r1", "--base", "main"], spec).code, 1, "a second init is refused");
});

test("D1 init records every local branch and its commit in branches.json, and leaves bfw/ branches out", () => {
  const s = setUp();
  const head = sh(s.repo, "git", "rev-parse", "main");
  sh(s.repo, "git", "branch", "release");
  sh(s.repo, "git", "branch", "feature/x");
  sh(s.repo, "git", "branch", "bfw/old/main");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  assert.deepEqual(JSON.parse(readFileSync(join(s.dir, "branches.json"), "utf8")), { main: head, release: head, "feature/x": head });
});

// ---------- D2, D3, D4, D5 ----------

test("D2-D5 two tasks run at once, report, merge, and are released", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a", "b"));
  s.ok(["start", "a"]);
  s.ok(["start", "b"]);
  for (const id of ["a", "b"]) {
    const t = s.task(id);
    assert.ok(["running", "review"].includes(t.state), t.state);
    assert.equal(t.branch, `bfw/r1/${id}`);
    assert.ok(Number(t.worker) > 0);
    const brief = readFileSync(join(s.dir, "briefs", `${id}.md`), "utf8");
    assert.match(brief, new RegExp(`test -f ${id}/done.txt`));
    assert.match(brief, /bfw-report/);
    assert.match(brief, /two features/);
  }
  const calls = callsLog(s);
  assert.match(calls, /-p/);
  assert.match(calls, /--model haiku/);
  assert.match(calls, /--output-format stream-json/);
  assert.match(calls, /--max-budget-usd 1/);
  assert.match(calls, /--strict-mcp-config/);
  const env = readFileSync(join(s.fakes, "env.log"), "utf8");
  assert.match(env, /^memory=1 claudecode=$/m, "workers write no auto memory and don't look nested");
  await settle(s, ["a", "b"]);
  assert.equal(s.task("a").state, "review");
  assert.equal(s.board().cost_usd, 0.1);
  s.ok(["merge", "a"]);
  s.ok(["merge", "b"]);
  assert.equal(s.task("a").state, "merged");
  assert.ok(existsSync(join(s.integration, "a", "done.txt")));
  assert.ok(existsSync(join(s.integration, "b", "done.txt")));
  s.ok(["finish", "a"]);
  s.ok(["finish", "b"]);
  assert.ok(!existsSync(join(s.dir, "worktrees", "a")));
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/a"], { cwd: s.repo }).status, 1, "merged branch deleted");
  const left = s.ledger().filter(r => !["released", "gone"].includes(String(r.state)) && !String(r.path ?? r.name).includes("_integration") && r.name !== "bfw/r1/main");
  assert.deepEqual(left, [], "every task resource released");
});

test("D5 finish keeps a worktree with stray files, and releases it on a later finish once they're gone", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  const stray = join(s.dir, "worktrees", "a", "scratch.txt");
  writeFileSync(stray, "left behind");
  s.ok(["finish", "a"]);
  assert.ok(existsSync(stray), "a dirty worktree is kept, untouched");
  rmSync(stray);
  s.ok(["finish", "a"]);
  assert.ok(!existsSync(join(s.dir, "worktrees", "a")));
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/a"], { cwd: s.repo }).status, 1, "and its merged branch deleted");
});

test("D3 a task claimed by a start that died before its worker began fails after a grace period", () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  // what a start killed between claiming the task and launching leaves behind
  const claim = spawnSync(process.execPath, [BOARD, "move", "--dir", s.dir], { input: JSON.stringify({ id: "a", to: "running", branch: "bfw/r1/a" }), encoding: "utf8" });
  assert.equal(claim.status, 0, claim.stderr);
  s.ok(["poll"]);
  assert.equal(s.task("a").state, "running", "a start still under way is left alone");
  const later = spawnSync(process.execPath, [DRIVER, "poll", "--dir", s.dir], { cwd: s.repo, env: { ...s.env, BFW_CLAIM_GRACE_MS: "0" }, encoding: "utf8" });
  assert.equal(later.status, 0, later.stderr);
  assert.equal(s.task("a").state, "failed");
  assert.match(s.task("a").reason, /before its worker started/);
});

test("D3 a worker that exits without a result fails its task; a blocked report blocks it", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a", "b"));
  s.mode("a", "noreport");
  s.mode("b", "blocked");
  s.ok(["start", "a"]);
  s.ok(["start", "b"]);
  await settle(s, ["a", "b"]);
  assert.equal(s.task("a").state, "failed");
  assert.match(s.task("a").reason, /without a result/);
  assert.equal(s.task("b").state, "blocked");
});

test("D2 start copies the ignored files BRUTE_FORCE_WALL.md lists into the worktree, and cleanup still removes it", async () => {
  const s = setUp();
  writeFileSync(join(s.repo, ".gitignore"), ".bfw/\n.env\nconfig/\n");
  mkdirSync(join(s.repo, "config"));
  writeFileSync(join(s.repo, ".env"), "SECRET=1\n");
  chmodSync(join(s.repo, ".env"), 0o600);
  writeFileSync(join(s.repo, "config", "local.json"), "{}\n");
  writeFileSync(join(s.repo, "BRUTE_FORCE_WALL.md"), [
    "# x", "", "## Copy into worktrees", "",
    "- `.env`: the API keys", "- `config/local.json`", "- `README`: tracked, so already there",
    "- `../outside`", "- `missing.txt`", "- `config/`: a folder", "", "## Standing criteria", "", "- `notes.md`", "",
  ].join("\n"));
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "project file");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  s.ok(["add"], tasks("a"));
  const r = s.ok(["start", "a"]);
  const wt = join(s.dir, "worktrees", "a");
  assert.equal(readFileSync(join(wt, ".env"), "utf8"), "SECRET=1\n");
  assert.equal(statSync(join(wt, ".env")).mode & 0o777, 0o600, "its mode is kept");
  assert.equal(readFileSync(join(wt, "config", "local.json"), "utf8"), "{}\n");
  assert.ok(!existsSync(join(s.dir, "worktrees", "outside")));
  assert.ok(!existsSync(join(wt, "notes.md")));
  assert.match(r.err, /not copied: .*\.\.\/outside.*missing\.txt/s);
  const rec = s.ledger().find(x => x.kind === "worktree" && x.path === realpathSync(wt))!;
  assert.equal(rec.copied, ".env,config/local.json");
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  s.ok(["finish", "a"]);
  assert.ok(!existsSync(wt), "copied files don't keep the worktree");
});

test("D2 start refuses what the board refuses, and creates nothing", () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: [{ id: "a", title: "a", files: ["x/**"], depends_on: [], done_check: "true", backend: "local", model: "haiku" }, { id: "b", title: "b", files: ["x/y"], depends_on: [], done_check: "true", backend: "local", model: "haiku" }] }));
  s.mode("a", "sleep");
  s.ok(["start", "a"]);
  const before = s.ledger().length;
  const r = s.run(["start", "b"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /clash/);
  assert.equal(s.ledger().length, before, "nothing ledgered");
  assert.ok(!existsSync(join(s.dir, "worktrees", "b")));
});

test("D4 a failing check, a conflict or a wrong sha blocks the task and leaves the integration branch as it was", async () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({
    tasks: [
      { id: "bad", title: "bad", files: ["bad/**"], depends_on: [], done_check: "test -f bad/missing.txt", backend: "local", model: "haiku" },
      { id: "readme", title: "readme", files: ["README"], depends_on: [], done_check: "true", backend: "local", model: "haiku" },
      { id: "liar", title: "liar", files: ["liar/**"], depends_on: [], done_check: "true", backend: "local", model: "haiku" },
    ],
  }));
  s.mode("readme", "readme");
  s.mode("liar", "wrongsha");
  for (const id of ["bad", "readme", "liar"]) s.ok(["start", id]);
  await settle(s, ["bad", "readme", "liar"]);
  writeFileSync(join(s.integration, "README"), "changed on the integration branch\n");
  sh(s.integration, "git", "commit", "-qam", "meanwhile");
  const head = sh(s.integration, "git", "rev-parse", "HEAD");
  for (const [id, why] of [["bad", /check/], ["readme", /conflict/], ["liar", /sha/]] as const) {
    const r = s.run(["merge", id]);
    assert.equal(r.code, 1, id);
    assert.equal(s.task(id).state, "blocked", id);
    assert.match(s.task(id).reason, why, id);
    assert.equal(sh(s.integration, "git", "rev-parse", "HEAD"), head, `${id}: integration unchanged`);
    assert.equal(sh(s.integration, "git", "status", "--porcelain"), "", `${id}: integration clean`);
  }
  s.ok(["finish", "bad"]);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/bad"], { cwd: s.repo }).status, 0, "an unmerged branch is kept");
});

test("D4 merge takes only the verified commit, runs the done_check even with nothing new, and a done_check that changes files blocks", async () => {
  const s = initialised();
  const one = (id: string, done_check: string) => ({ id, title: id, files: [`${id}/**`], depends_on: [], done_check, backend: "local", model: "haiku" });
  s.ok(["add"], JSON.stringify({ tasks: [one("empty", "test -f empty/done.txt"), one("moved", "true"), one("dirty", "echo x >> README"), one("litter", "touch litter.txt; false")] }));
  s.mode("empty", "nocommit");
  s.mode("moved", "moved");
  s.ok(["start", "empty"]);
  s.ok(["start", "moved"]);
  s.ok(["start", "dirty"]);
  await settle(s, ["empty", "moved", "dirty"]); // three at a time
  s.ok(["start", "litter"]);
  await settle(s, ["litter"]);
  const head = sh(s.integration, "git", "rev-parse", "HEAD");
  for (const [id, why] of [["empty", /check/], ["moved", /branch|sha/], ["dirty", /changed/], ["litter", /check/]] as const) {
    assert.equal(s.task(id).state, "review", id);
    const r = s.run(["merge", id]);
    assert.equal(r.code, 1, `${id}: ${r.out}`);
    assert.equal(s.task(id).state, "blocked", id);
    assert.match(s.task(id).reason, why, id);
    assert.equal(sh(s.integration, "git", "rev-parse", "HEAD"), head, `${id}: integration unchanged`);
    assert.equal(sh(s.integration, "git", "status", "--porcelain"), "", `${id}: integration clean`);
  }
});

test("D4 merge blocks a branch that changes a file that judges the work, however it got there", async () => {
  const s = initialised();
  // what each worker does in its worktree, then commits; done_check passes for all of them
  const work: Record<string, string> = {
    added: "mkdir -p tests/acceptance && echo 'test(1)' > tests/acceptance/x.test.mjs",
    nested: "mkdir -p tests/acceptance/deep/er && echo x > tests/acceptance/deep/er/y.txt",
    cased: "mkdir -p Tests/Acceptance && echo x > Tests/Acceptance/z.test.mjs",
    neutered: "printf 'exit 0\\n' > scripts/check.sh",
    renamed: "git mv scripts/check.sh scripts/check-old.sh",
    review: "echo 'anything goes' > REVIEW.md",
    hook: "mkdir -p .claude/hooks && echo 'exit 0' > .claude/hooks/bfw-stop.sh",
    settings: "mkdir -p .claude && echo '{}' > .claude/settings.json",
    linked: "mkdir -p tests && ln -s /tmp tests/acceptance",
    hooklink: "mkdir -p .claude && ln -s /tmp .claude/hooks",
    gitlink: "mkdir -p tests && git init -q tests/acceptance && git -C tests/acceptance -c user.name=x -c user.email=x@x commit -q --allow-empty -m x && git add tests/acceptance 2>/dev/null",
    // near misses: these merge
    near: "mkdir -p tests docs/scripts .claude && echo x > tests/acceptance-notes.md && echo x > docs/scripts/check.sh && echo x > .claude/notes.md && echo x > REVIEW.md.bak",
    reverted: "echo 'exit 0' > scripts/check.sh && git commit -qam weaken && git revert --no-edit HEAD >/dev/null && echo ok > reverted.txt",
  };
  const blocked = ["added", "nested", "cased", "neutered", "renamed", "review", "hook", "settings", "linked", "hooklink", "gitlink"];
  s.ok(["add"], JSON.stringify({ tasks: Object.keys(work).map(id => ({ id, title: id, files: [`${id}/**`], depends_on: [], done_check: "true", backend: "local", model: "haiku" })) }));
  for (const [id, cmd] of Object.entries(work)) {
    s.mode(id, "script");
    writeFileSync(join(s.fakes, `${id}.sh`), `set -e\n${cmd}\n`);
  }
  const ids = Object.keys(work);
  for (let i = 0; i < ids.length; i += 3) {
    for (const id of ids.slice(i, i + 3)) s.ok(["start", id]);
    await settle(s, ids.slice(i, i + 3));
  }
  // the lead commits acceptance tests on the integration branch after the tasks branched: they
  // are the lead's, never counted against a task
  mkdirSync(join(s.integration, "tests", "acceptance"), { recursive: true });
  writeFileSync(join(s.integration, "tests", "acceptance", "lead.test.mjs"), "// the lead's\n");
  sh(s.integration, "git", "add", "-A");
  sh(s.integration, "git", "commit", "-qm", "acceptance tests");
  for (const id of blocked) {
    assert.equal(s.task(id).state, "review", id);
    const head = sh(s.integration, "git", "rev-parse", "HEAD");
    const r = s.run(["merge", id]);
    assert.equal(r.code, 1, `${id}: ${r.out}${r.err}`);
    assert.equal(s.task(id).state, "blocked", id);
    assert.match(s.task(id).reason, /judge/, id);
    assert.equal(sh(s.integration, "git", "rev-parse", "HEAD"), head, `${id}: integration unchanged`);
    assert.equal(sh(s.integration, "git", "status", "--porcelain"), "", `${id}: integration clean`);
  }
  assert.match(s.task("renamed").reason, /scripts\/check\.sh/);
  assert.match(s.task("cased").reason, /Tests\/Acceptance\/z\.test\.mjs/);
  for (const id of ["near", "reverted"]) {
    const r = s.run(["merge", id]);
    assert.equal(r.code, 0, `${id}: ${r.out}${r.err}`);
    assert.equal(s.task(id).state, "merged", id);
  }
});

test("D11 --in reads init's, add's and fix's input from a file, so a sandbox exclusion can match the bare command", async () => {
  const s = setUp();
  writeFileSync(join(s.root, "spec.json"), spec);
  writeFileSync(join(s.repo, "tasks.json"), tasks("a"));
  writeFileSync(join(s.repo, "findings.txt"), "the test is missing\n");
  s.ok(["init", "--run", "r1", "--base", "main", "--in", join(s.root, "spec.json")]);
  assert.equal(s.board().spec.goal, "two features");
  s.ok(["add", "--in", "tasks.json"]); // relative to the repo
  assert.equal(s.task("a").state, "todo");
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["fix", "a", "--in", "findings.txt"]);
  mkdirSync(join(s.repo, "sub"));
  writeFileSync(join(s.repo, "sub", "more.json"), tasks("b"));
  const fromSub = spawnSync(process.execPath, [DRIVER, "add", "--in", "sub/more.json", "--dir", s.dir], { cwd: join(s.repo, "sub"), encoding: "utf8", env: s.env });
  assert.equal(fromSub.status, 0, fromSub.stderr); // relative to the repo, wherever it runs
  assert.equal(s.task("b").state, "todo");
  assert.match(callsLog(s), /the test is missing/);
  const missing = s.run(["add", "--in", "nope.json"]);
  assert.equal(missing.code, 1);
  assert.match(missing.err, /nope\.json/);
});

test("D12 commit commits everything in the integration worktree, and only there", () => {
  const s = initialised();
  mkdirSync(join(s.integration, "tests", "acceptance"), { recursive: true });
  writeFileSync(join(s.integration, "tests", "acceptance", "a.test.mjs"), "// a\n");
  writeFileSync(join(s.integration, "README"), "changed\n");
  s.ok(["commit", "--message", "acceptance tests"]);
  assert.equal(sh(s.integration, "git", "log", "-1", "--format=%s"), "acceptance tests");
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  assert.equal(sh(s.repo, "git", "rev-parse", "main"), sh(s.repo, "git", "rev-parse", "bfw/r1/main~1"), "main untouched");
  const nothing = s.run(["commit", "--message", "again"]);
  assert.equal(nothing.code, 1);
  assert.match(nothing.err, /nothing to commit/);
  writeFileSync(join(s.integration, "x.txt"), "x\n");
  for (const args of [["commit"], ["commit", "--message", " "]]) {
    const r = s.run(args);
    assert.equal(r.code, 1, args.join(" "));
    assert.match(r.err, /--message/);
  }
});

test("D13 a worker can't run the driver or the ledger: they run outside the sandbox for the lead alone", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  const before = readFileSync(join(s.dir, "board.json"), "utf8");
  const wt = join(s.dir, "worktrees", "a");
  const tries: [string, string[], string, NodeJS.ProcessEnv][] = [
    ["BFW_TASK set", [DRIVER, "merge", "a", "--dir", s.dir], s.repo, { BFW_TASK: "a" }],
    ["BFW_TASK empty", [DRIVER, "commit", "--message", "x", "--dir", s.dir], s.repo, { BFW_TASK: "" }],
    ["in its worktree", [DRIVER, "merge", "a", "--dir", s.dir], wt, {}],
    ["in the run folder", [DRIVER, "commit", "--message", "x", "--dir", s.dir], s.dir, {}],
    ["in the integration worktree", [DRIVER, "commit", "--message", "x", "--dir", s.dir], s.integration, {}],
    ["ledger, BFW_TASK set", [LEDGER, "list", "--dir", s.dir], s.repo, { BFW_TASK: "a" }],
    ["ledger, in its worktree", [LEDGER, "cleanup", "--apply", "--dir", s.dir], wt, {}],
  ];
  for (const [name, args, cwd, extra] of tries) {
    const r = spawnSync(process.execPath, args, { cwd, encoding: "utf8", env: { ...s.env, ...extra } });
    assert.equal(r.status, 1, name);
    assert.match(r.stderr, /lead|repo root/, name);
  }
  assert.equal(readFileSync(join(s.dir, "board.json"), "utf8"), before, "the board is untouched");
  assert.equal(s.task("a").state, "review");
  s.ok(["merge", "a"]); // the lead, from the repo root, still can
});

test("D4 merge's judged files are the guard's", async () => {
  // a computed path, so tsc leaves the mod's files out of the scripts' project
  const { wouldDeny } = (await import(new URL("../hooks/guard.ts", import.meta.url).href)) as { wouldDeny: (tool: string, input: Record<string, unknown>, cwd: string) => string | undefined };
  for (const p of ["tests/acceptance", ".claude/hooks", "tests/acceptance/a.ts", "tests/acceptance/x/y", "TESTS/ACCEPTANCE/a", "REVIEW.md", "review.md", "scripts/check.sh", ".claude/hooks/x.sh", ".claude/settings.json", ".claude/settings.local.json",
    "tests/acceptance", "tests/acceptance-notes.md", "REVIEW.md.bak", "docs/REVIEW.md", "scripts/check.sh.orig", "docs/scripts/check.sh", ".claude/notes.md", ".claude/settings/x.json", "src/a.ts"]) {
    assert.equal(JUDGED.test(p), wouldDeny("Write", { file_path: p }, "/r") !== undefined, p);
  }
});

test("D4 a done_check that removes the integration worktree blocks the task instead of crashing", async () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: [{ id: "a", title: "a", files: ["a/**"], depends_on: [], done_check: 'rm -rf "$PWD"', backend: "local", model: "haiku" }] }));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  const r = s.run(["merge", "a"]);
  assert.equal(r.code, 1);
  assert.equal(s.task("a").state, "blocked");
});

test("D2 two starts at once with clashing files launch one worker", async () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: ["x", "y"].map(id => ({ id, title: id, files: ["shared/**"], depends_on: [], done_check: "true", backend: "local", model: "haiku" })) }));
  s.mode("x", "sleep");
  s.mode("y", "sleep");
  const go = (id: string) => new Promise<number | null>(res => spawn(process.execPath, [DRIVER, "start", id, "--dir", s.dir], { cwd: s.repo, env: s.env, stdio: "ignore" }).on("exit", res));
  const codes = await Promise.all([go("x"), go("y")]);
  assert.deepEqual([...codes].sort(), [0, 1]);
  const states = ["x", "y"].map(id => s.task(id).state).sort();
  assert.deepEqual(states, ["running", "todo"]);
  const loser = s.task("x").state === "todo" ? "x" : "y";
  assert.ok(!existsSync(join(s.dir, "worktrees", loser)), "the loser made no worktree");
  const launched = callsLog(s).split("\n").filter(l => l.startsWith("-p ")).length;
  assert.equal(launched, 1);
});

test("D1 init refuses a run whose branch already exists, and writes nothing", () => {
  const s = setUp();
  sh(s.repo, "git", "branch", "bfw/r1/main");
  const r = s.run(["init", "--run", "r1", "--base", "main"], spec);
  assert.equal(r.code, 1);
  assert.match(r.err, /already exists/);
  assert.ok(!existsSync(join(s.dir, "board.json")));
});

// ---------- D9, D10 ----------

test("D9 wait returns once a running task finishes, and after its timeout otherwise", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.mode("a", "slow");
  s.ok(["start", "a"]);
  const t0 = Date.now();
  const r = s.ok(["wait", "--timeout-sec", "20"]);
  assert.ok(Date.now() - t0 < 15_000);
  assert.match(r.out, /a: review/);
  assert.equal(s.task("a").state, "review");
  const t1 = Date.now();
  const idle = s.ok(["wait", "--timeout-sec", "1"]);
  assert.match(idle.out, /nothing running/);
  assert.ok(Date.now() - t1 < 5_000);
});

test("D10 fix resumes the worker's session with the findings, once", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  assert.equal(s.task("a").state, "review");
  s.ok(["fix", "a"], "The reviewer found: add a newline at the end of done.txt.");
  assert.equal(s.task("a").state, "running");
  assert.equal(s.task("a").rounds, 1);
  const calls = callsLog(s);
  const fixCall = calls.slice(calls.lastIndexOf("-p "));
  assert.match(fixCall, /--resume sess-a/);
  assert.match(fixCall, /add a newline/);
  await settle(s, ["a"]);
  assert.equal(s.task("a").state, "review");
  const again = s.run(["fix", "a"], "more");
  assert.equal(again.code, 1);
  assert.match(again.err, /fix round/);
  assert.equal(s.run(["fix", "a"], "").code, 1, "findings are required");
});

// ---------- D6, D7 ----------

test("D6 stop also ends what the worker started", { skip: !PS && "needs ps, which the sandbox blocks" }, async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.mode("a", "child");
  s.ok(["start", "a"]);
  const file = join(s.fakes, "child.pid");
  for (let i = 0; i < 50 && !existsSync(file); i++) await new Promise(res => setTimeout(res, 100));
  const child = Number(readFileSync(file, "utf8"));
  s.ok(["stop", "a"]);
  await new Promise(res => setTimeout(res, 300));
  assert.throws(() => process.kill(child, 0), "the worker's child is gone too");
});

test("D6 stop ends a running worker and blocks its task", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.mode("a", "sleep");
  s.ok(["start", "a"]);
  const pid = Number(s.task("a").worker);
  const r = s.run(["stop", "a"]);
  if (PS) {
    assert.equal(r.code, 0, r.err);
    assert.equal(s.task("a").state, "blocked");
    assert.match(s.task("a").reason, /stopped/);
    await new Promise(res => setTimeout(res, 200));
    assert.throws(() => process.kill(pid, 0));
  } else {
    assert.equal(r.code, 1, "can't verify the pid in the sandbox, so it isn't signalled");
    assert.match(r.err, /ps/);
    assert.equal(s.task("a").state, "running");
    process.kill(pid, "SIGKILL");
  }
});

test("D7 gate runs scripts/check.sh on the integration worktree", () => {
  const s = initialised();
  assert.equal(s.run(["gate"]).code, 0);
  writeFileSync(join(s.integration, "broken"), "");
  const r = s.run(["gate"]);
  assert.equal(r.code, 1);
  assert.match(r.out + r.err, /fail/i);
});

// ---------- D8, E1 ----------

test("D8 C8 the driver pushes in two places only, never calls gh, forces, or resets", () => {
  const src = readFileSync(DRIVER, "utf8");
  for (const bad of [/"gh"/, /--force/, /"-f"/, /"\+/, /"-D"/, /"--hard"/, /reset/]) assert.doesNotMatch(src, bad);
  assert.equal(src.match(/"push"/g)?.length, 2, "two pushes: pushIntegration and writeQueue");
});

test("R10 the runner pushes in one place only, never calls gh, forces, or resets", () => {
  const src = readFileSync(RUNNER, "utf8");
  for (const bad of [/"gh"/, /--force/, /"-f"/, /"\+/, /"-D"/, /"--hard"/, /reset/]) assert.doesNotMatch(src, bad);
  assert.equal(src.match(/"push"/g)?.length, 1, "one push, of a task branch with its report");
});

test("E1 ledger cleanup --id acts only on the named records", () => {
  const s = initialised();
  const recs = s.ledger();
  const wt = recs.find(r => r.kind === "worktree")!;
  const br = recs.find(r => r.kind === "branch")!;
  const r = spawnSync(process.execPath, [LEDGER, "cleanup", "--apply", "--id", wt.id!, "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: s.env });
  assert.equal(r.status, 0, r.stderr);
  const after_ = Object.fromEntries(s.ledger().map(x => [x.id, x.state]));
  assert.equal(after_[wt.id!], "released");
  assert.equal(after_[br.id!], "live");
});

// ---------- Phase 3: cloud tasks ----------

// A run whose repo has an origin: a bare repo in the temp root.
function withOrigin({ launch = false } = {}) {
  const s = setUp();
  // the cloud tests below attach a session by hand unless they test the launch itself
  if (!launch) s.env.BFW_CLOUD_LAUNCH = "manual";
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", "-b", "main", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  // what the setup skill commits: a cloud worker may archive its own session
  allowArchive(s.repo, ARCHIVE_RULE);
  sh(s.repo, "git", "push", "-q", "origin", "main");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  return { ...s, origin };
}

const ARCHIVE_RULE = { permissions: { allow: ["mcp__claude-code-remote__archive_session"] } };

function allowArchive(repo: string, settings: unknown) {
  mkdirSync(join(repo, ".claude"), { recursive: true });
  writeFileSync(join(repo, ".claude", "settings.json"), typeof settings === "string" ? settings : JSON.stringify(settings));
  sh(repo, "git", "add", ".claude/settings.json");
  sh(repo, "git", "commit", "-qm", "settings");
}

const cloudTask = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: id, files: [`${id}/**`], depends_on: [], done_check: `test -f ${id}/done.txt`, backend: "cloud", model: "sonnet", ...extra });

// What a cloud worker does with its brief: branch from origin's integration branch, commit,
// end with an empty commit carrying the report, push.
function fakeCloud(s: ReturnType<typeof withOrigin>, id: string, { sha, extra, side }: { sha?: string; extra?: boolean; side?: boolean } = {}) {
  const clone = join(s.root, `cloud-${id}`);
  sh(s.root, "git", "clone", "-q", s.origin, clone);
  sh(clone, "git", "config", "user.email", "c@example.invalid");
  sh(clone, "git", "config", "user.name", "c");
  sh(clone, "git", "checkout", "-q", "-b", `bfw/r1/${id}`, "origin/bfw/r1/main");
  mkdirSync(join(clone, id));
  writeFileSync(join(clone, id, "done.txt"), "ok\n");
  sh(clone, "git", "add", "-A");
  sh(clone, "git", "commit", "-qm", `${id}: the work`);
  const work = sh(clone, "git", "rev-parse", "HEAD");
  const report = JSON.stringify({ status: "done", summary: `${id} done`, verified_sha: sha ?? work, checks: [`test -f ${id}/done.txt: passed`], left_running: [] });
  const message = "```bfw-report\n" + report + "\n```";
  if (extra) {
    writeFileSync(join(clone, id, "extra.txt"), "slipped in\n");
    sh(clone, "git", "add", "-A");
  }
  if (side) {
    // a report commit that is a merge: its second parent is work the lead never sees
    sh(clone, "git", "checkout", "-q", "-b", "side", "origin/bfw/r1/main");
    writeFileSync(join(clone, "q.txt"), "hidden\n");
    sh(clone, "git", "add", "-A");
    sh(clone, "git", "commit", "-qm", "hidden work");
    sh(clone, "git", "checkout", "-q", `bfw/r1/${id}`);
    sh(clone, "git", "merge", "-q", "-s", "ours", "--no-ff", "-m", "bfw-report", "-m", message, "side");
  } else sh(clone, "git", "commit", "-q", "--allow-empty", "-m", "bfw-report", "-m", message);
  sh(clone, "git", "push", "-q", "origin", `bfw/r1/${id}`);
  return work;
}

const remoteHas = (s: ReturnType<typeof withOrigin>, ref: string) => spawnSync("git", ["ls-remote", "--exit-code", s.origin, `refs/heads/${ref}`]).status === 0;

test("C2-C6 a cloud task: start pushes the integration branch and claims it, attach records the session, poll reads the pushed report, merge pushes the result", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const started = s.ok(["start", "c"]);
  assert.match(started.out, /briefs\/c\.md/);
  assert.match(started.out, /attach c --session/);
  assert.ok(remoteHas(s, "bfw/r1/main"), "the integration branch is on origin");
  assert.equal(s.task("c").state, "running");
  assert.ok(!existsSync(join(s.dir, "worktrees", "c")), "no worktree for a cloud task");
  const brief = readFileSync(join(s.dir, "briefs", "c.md"), "utf8");
  assert.match(brief, /origin\/bfw\/r1\/main/);
  assert.match(brief, /--allow-empty/);
  s.ok(["attach", "c", "--session", "session_01abc"]);
  assert.equal(s.task("c").worker, "session_01abc");
  assert.ok(s.ledger().some(r => r.kind === "cloud-session" && r.session === "session_01abc" && r.state === "live"));

  s.ok(["poll"]);
  assert.equal(s.task("c").state, "running", "nothing pushed yet");
  const work = fakeCloud(s, "c");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "review");
  assert.equal(s.task("c").verified_sha, work);

  s.ok(["merge", "c"]);
  assert.equal(s.task("c").state, "merged");
  const pushed = sh(s.repo, "git", "ls-remote", s.origin, "refs/heads/bfw/r1/main").split(/\s/)[0];
  assert.equal(pushed, sh(s.integration, "git", "rev-parse", "HEAD"), "merge pushed the integration branch");
  assert.ok(existsSync(join(s.integration, "c", "done.txt")));
  assert.equal(sh(s.integration, "git", "log", "-1", "--format=%P").split(" ")[1], work, "the report commit isn't merged");

  const fin = s.ok(["finish", "c"]);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/c"], { cwd: s.repo }).status, 1, "local branch deleted");
  assert.ok(!remoteHas(s, "bfw/r1/c"), `the merged task branch is deleted on origin: ${fin.out}`);
  assert.match(fin.out, /asked\tarchive cloud session session_01abc \(asked the session to archive itself; see https:\/\/claude\.ai\/code\/session_01abc\)/);
});

test("C2 start refuses a cloud task with no origin, or an origin whose integration branch went elsewhere, and claims nothing", () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const r = s.run(["start", "c"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /origin/);
  assert.equal(s.task("c").state, "todo");

  const o = withOrigin();
  o.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const other = join(o.root, "other");
  sh(o.root, "git", "clone", "-q", o.origin, other);
  sh(other, "git", "commit", "-q", "--allow-empty", "-m", "someone else", "--author", "x <x@example.invalid>");
  sh(other, "git", "-c", "user.email=x@example.invalid", "-c", "user.name=x", "push", "-q", "origin", "HEAD:refs/heads/bfw/r1/main");
  const d = o.run(["start", "c"]);
  assert.equal(d.code, 1);
  assert.match(d.err, /diverged|not .*ancestor|elsewhere/);
  assert.equal(o.task("c").state, "todo");
});

test("C3 attach refuses a task that isn't a running cloud task, and an id that isn't a session id", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c"), { ...cloudTask("l"), backend: "local" }] }));
  assert.equal(s.run(["attach", "c", "--session", "session_1"]).code, 1, "not running");
  s.ok(["start", "c"]);
  assert.equal(s.run(["attach", "c", "--session", "rm -rf /"]).code, 1);
  assert.equal(s.run(["attach", "c", "--session", ""]).code, 1);
  assert.equal(s.run(["attach", "l", "--session", "session_1"]).code, 1, "not cloud");
  s.ok(["attach", "c", "--session", "cse_123"]);
});

test("C4 a cloud worker that never reports fails after the timeout; a report with the wrong sha fails it", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("a"), cloudTask("b")] }));
  s.ok(["start", "a"]);
  s.ok(["start", "b"]);
  s.ok(["attach", "a", "--session", "session_a"]);
  s.ok(["attach", "b", "--session", "session_b"]);
  fakeCloud(s, "b", { sha: "abcdef1234567" });
  s.ok(["poll"]);
  assert.equal(s.task("a").state, "running");
  assert.equal(s.task("b").state, "failed");
  assert.match(s.task("b").reason, /sha/);
  const late = spawnSync(process.execPath, [DRIVER, "poll", "--dir", s.dir], { cwd: s.repo, env: { ...s.env, BFW_CLOUD_TIMEOUT_MIN: "0" }, encoding: "utf8" });
  assert.equal(late.status, 0, late.stderr);
  assert.equal(s.task("a").state, "failed");
  assert.match(s.task("a").reason, /no report/);
});

test("C4 wait waits on cloud tasks too, fetching at its own slower pace", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  s.ok(["start", "c"]);
  s.ok(["attach", "c", "--session", "session_c"]);
  const quick = spawnSync(process.execPath, [DRIVER, "wait", "--timeout-sec", "2", "--dir", s.dir], { cwd: s.repo, env: { ...s.env, BFW_CLOUD_POLL_SEC: "1" }, encoding: "utf8" });
  assert.match(quick.stdout, /still running after 2 s: c/);
  fakeCloud(s, "c");
  const done = spawnSync(process.execPath, [DRIVER, "wait", "--timeout-sec", "10", "--dir", s.dir], { cwd: s.repo, env: { ...s.env, BFW_CLOUD_POLL_SEC: "1" }, encoding: "utf8" });
  assert.match(done.stdout, /c: review/);
});

test("C4 a report commit that changes files, or is a merge, fails the task; cleanup keeps such a branch", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("x"), cloudTask("m")] }));
  for (const id of ["x", "m"]) {
    s.ok(["start", id]);
    s.ok(["attach", id, "--session", `session_${id}`]);
  }
  fakeCloud(s, "x", { extra: true });
  fakeCloud(s, "m", { side: true });
  s.ok(["poll"]);
  assert.equal(s.task("x").state, "failed");
  assert.match(s.task("x").reason, /report commit/);
  assert.equal(s.task("m").state, "failed");
  assert.match(s.task("m").reason, /report commit/);
  const apply = spawnSync(process.execPath, [LEDGER, "cleanup", "--apply", "--include-remote", "--dir", s.dir], { cwd: s.repo, encoding: "utf8" });
  assert.ok(remoteHas(s, "bfw/r1/m"), `the hidden work isn't deleted: ${apply.stdout}`);
  assert.ok(remoteHas(s, "bfw/r1/x"));
});

test("C4 origin being unreachable doesn't count toward the no-report timeout", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  s.ok(["start", "c"]);
  s.ok(["attach", "c", "--session", "session_c"]);
  fakeCloud(s, "c");
  const away = `${s.origin}.away`;
  renameSync(s.origin, away);
  const r = spawnSync(process.execPath, [DRIVER, "poll", "--dir", s.dir], { cwd: s.repo, env: { ...s.env, BFW_CLOUD_TIMEOUT_MIN: "0" }, encoding: "utf8" });
  assert.match(r.stderr, /couldn't fetch/);
  assert.equal(s.task("c").state, "running");
  renameSync(away, s.origin);
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "review");
});

const PTY = spawnSync("script", process.platform === "darwin" ? ["-q", "/dev/null", "true"] : ["-qec", "true", "/dev/null"], { stdio: "ignore" }).status === 0;

test("C10 start launches the cloud session itself through a pseudo-terminal and attaches it", { skip: !PTY && "needs a pseudo-terminal, which the sandbox blocks" }, () => {
  const s = withOrigin({ launch: true });
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const started = s.ok(["start", "c"]);
  const session = /session_01fake\d+/.exec(started.out)?.[0];
  assert.ok(session, started.out);
  assert.equal(s.task("c").state, "running");
  assert.equal(s.task("c").worker, session);
  assert.ok(s.ledger().some(r => r.kind === "cloud-session" && r.session === session && r.state === "live"));
  const call = callsLog(s);
  assert.match(call, /^--cloud /m);
  assert.match(call, /origin\/bfw\/r1\/main/, "the prompt is the brief");
  assert.match(call, /--name bfw r1: c/);
  assert.equal(s.run(["attach", "c", "--session", "session_other"]).code, 1, "an attached task can't be attached again");
  assert.match(callsLog(s), /^--cloud [\s\S]* --name bfw r1: c --permission-mode auto$/m, "in auto mode, so it can archive itself with no one there");
});

test("C10 when the launch fails, start leaves the task claimed and says how to start it by hand", { skip: !PTY && "needs a pseudo-terminal, which the sandbox blocks" }, () => {
  const s = withOrigin({ launch: true });
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c"), cloudTask("d")] }));
  writeFileSync(join(s.fakes, "cloud"), "fail");
  const failed = s.ok(["start", "c"]);
  assert.match(failed.out, /not signed in/);
  assert.match(failed.out, /attach c --session/);
  assert.equal(s.task("c").state, "running");
  assert.equal(s.task("c").worker, undefined);
  writeFileSync(join(s.fakes, "cloud"), "garbled");
  const garbled = s.ok(["start", "d"]);
  assert.match(garbled.out, /no session id/);
  s.ok(["attach", "d", "--session", "session_01byhand"]);
  assert.equal(s.task("d").worker, "session_01byhand");
});

test("C10 a launch that stops at the folder trust prompt says so, without waiting out the default timeout", { skip: !PTY && "needs a pseudo-terminal, which the sandbox blocks" }, () => {
  const s = withOrigin({ launch: true });
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  writeFileSync(join(s.fakes, "cloud"), "trust");
  const r = s.run(["start", "c"], "", { BFW_CLOUD_LAUNCH_SEC: "2" });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /stopped at its "Trust this folder\?" prompt/);
  assert.match(r.out, /attach c --session/);
});

test("C10 BFW_CLOUD_LAUNCH=manual skips the launch", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const started = s.ok(["start", "c"]);
  assert.match(started.out, /attach c --session/);
  assert.ok(!existsSync(join(s.fakes, "calls.log")) || !/--cloud/.test(callsLog(s)));
});

test("C11 a cloud task left to start by hand warns when the default branch's settings would make its worker ask about routine work", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c"), cloudTask("d")] }));
  const bare = s.ok(["start", "c"]).out;
  assert.match(bare, /ask the user before each edit, commit and push: \.claude\/settings\.json on origin\/main doesn't allow Edit, Bash\(git commit \*\), Bash\(git push origin bfw\/\*\)/);
  assert.match(bare, /auto mode if it takes one/);
  allowArchive(s.repo, { permissions: { allow: ["mcp__claude-code-remote__archive_session", "Edit", "Write", "Bash(git commit *)", "Bash(git push origin bfw/*)"] } });
  sh(s.repo, "git", "push", "-q", "origin", "main");
  assert.doesNotMatch(s.ok(["start", "d"]).out, /ask the user before each edit/);
});

// ---------- runners ----------

const runnerTask = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: id, files: [`${id}/**`], depends_on: [], done_check: `test -f ${id}/done.txt`, backend: "runner", model: "haiku", budget_usd: 1, ...extra });

// A runner's machine: a clone of origin that fetches the runner script as its brief says, and
// runs it with the fake claude.
function runnerMachine(s: ReturnType<typeof withOrigin>, name = "r1") {
  const dir = join(s.root, `runner-${name}`);
  sh(s.root, "git", "clone", "-q", s.origin, dir);
  sh(dir, "git", "config", "user.email", "r@example.invalid");
  sh(dir, "git", "config", "user.name", "r");
  sh(dir, "git", "fetch", "-q", "origin", "+refs/heads/bfw/r1/runners:refs/bfw/runners");
  sh(dir, "git", "restore", "--source=refs/bfw/runners", "--worktree", "--", ".bfw/runner.ts");
  const run = (seconds = 3): Run => {
    const r = spawnSync(process.execPath, [join(dir, ".bfw", "runner.ts"), "--run", "r1", "--name", name, "--for", String(seconds), "--poll", "0.2"], { cwd: dir, encoding: "utf8", env: { ...s.env, CLAUDECODE: "1" }, timeout: 120_000, killSignal: "SIGKILL" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  return { dir, run };
}

const onOrigin = (s: ReturnType<typeof withOrigin>, ref: string, path: string) => {
  const r = spawnSync("git", ["--git-dir", s.origin, "show", `refs/heads/${ref}:${path}`], { encoding: "utf8" });
  return r.status === 0 ? r.stdout : undefined;
};

test("R1 runners start refuses without what the user approved, and starts nothing", () => {
  const s = withOrigin();
  for (const more of [[], ["--approved", "  "]]) {
    const r = s.run(["runners", "start", "--count", "1", ...more]);
    assert.equal(r.code, 1);
    assert.match(r.err, /--approved/);
  }
  assert.ok(!remoteHas(s, "bfw/r1/runners"));
});

test("R1 runners start puts the runner script and its queue on origin, writes each runner's brief, and records sessions attached by hand", () => {
  const s = withOrigin();
  const r = s.ok(["runners", "start", "--count", "2", "--approved", APPROVED]);
  assert.match(r.out, /runners attach r1 --session/);
  assert.match(r.out, /runners attach r2 --session/);
  assert.equal(onOrigin(s, "bfw/r1/runners", ".bfw/runner.ts"), readFileSync(RUNNER, "utf8"));
  assert.deepEqual(JSON.parse(onOrigin(s, "bfw/r1/runners", "runners.json")!), { run: "r1", names: ["r1", "r2"] });
  assert.match(s.run(["runners", "start", "--count", "1", "--approved", APPROVED, "--slots", "2"]).err, /one task at a time/);
  assert.ok(remoteHas(s, "bfw/r1/main"), "the integration branch is on origin for the runners");
  const brief = readFileSync(join(s.dir, "briefs", "runner-r2.md"), "utf8");
  assert.match(brief, /node \.bfw\/runner\.ts --run r1 --name r2 --for 540/);
  assert.ok(brief.includes(`What the user approved, as the lead session recorded it: ${APPROVED}\n`));
  assert.match(brief, /exactly as written, as the whole command/);
  assert.doesNotMatch(brief, /Nobody will answer|\{\{/);
  assert.match(brief, /git restore --source=refs\/bfw\/runners --worktree -- \.bfw\/runner\.ts/);
  assert.match(r.out, /doesn't allow Bash\(git restore --source=refs\/bfw\/runners \*\), Bash\(node \.bfw\/runner\.ts \*\)/, "warns that the runner sessions would ask");

  s.ok(["runners", "attach", "r1", "--session", "session_01run"]);
  assert.ok(s.ledger().some(x => x.kind === "cloud-session" && x.session === "session_01run" && x.task === "runner-r1" && x.state === "live"));
  assert.equal(s.run(["runners", "attach", "r1", "--session", "session_01other"]).code, 1, "attached already");
  assert.equal(s.run(["runners", "attach", "r9", "--session", "session_01other"]).code, 1, "no such runner");
  assert.equal(s.run(["runners", "attach", "r2", "--session", "nope"]).code, 1, "not a session id");
  assert.equal(s.run(["runners", "start", "--count", "1", "--approved", APPROVED]).code, 1, "started already");
  const status = s.ok(["runners"]).out;
  assert.match(status, /^r1\thttps:\/\/claude\.ai\/code\/session_01run\tidle$/m);
  assert.match(status, /^r2\t\(no session attached\)\tidle$/m);
});

test("R2 a runner task goes to an idle runner, one task each, as an assignment on the queue; none idle, or no runners, and it waits", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runnerTask("a"), runnerTask("b"), runnerTask("c")] }));
  const none = s.run(["start", "a"]);
  assert.equal(none.code, 1);
  assert.match(none.err, /runners start/);
  assert.equal(s.task("a").state, "todo");
  s.ok(["runners", "start", "--count", "2", "--approved", APPROVED]);
  s.ok(["start", "a"]);
  s.ok(["start", "b"]);
  assert.deepEqual([s.task("a").worker, s.task("b").worker].sort(), ["runner:r1", "runner:r2"]);
  const name = s.task("a").worker.replace("runner:", "");
  const a = JSON.parse(onOrigin(s, "bfw/r1/runners", `queue/${name}/a.json`)!);
  assert.equal(a.round, 0);
  assert.equal(a.branch, "bfw/r1/a");
  assert.equal(a.base, sh(s.repo, "git", "rev-parse", "bfw/r1/main"));
  assert.equal(a.done_check, "test -f a/done.txt");
  assert.match(a.prompt, /# Your task: a \(a\)/);
  const busy = s.run(["start", "c"]);
  assert.equal(busy.code, 1);
  assert.match(busy.err, /every runner is busy/);
  assert.equal(s.task("c").state, "todo");
});

test("R3-R4 a runner runs its worker, pushes the report with the cost, and run reviews, merges and finishes it; the runner lets it go, and stops when finish-run deletes the queue", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runnerTask("a")] }));
  s.ok(["runners", "start", "--count", "1", "--approved", APPROVED]);
  s.ok(["runners", "attach", "r1", "--session", "session_01run"]);
  const m = runnerMachine(s);
  s.ok(["start", "a"]);
  const first = m.run();
  assert.equal(first.code, 0, first.err);
  assert.match(first.out, /^a: worker \d+$/m);
  assert.match(first.out, /^a: reported done$/m);
  assert.match(first.out, /^bfw-runner: idle$/m);
  const tip = sh(s.repo, "git", "ls-remote", s.origin, "refs/heads/bfw/r1/a").split(/\s/)[0]!;
  const msg = spawnSync("git", ["--git-dir", s.origin, "log", "-1", "--format=%B", tip], { encoding: "utf8" }).stdout;
  assert.match(msg, /```bfw-report/);
  assert.match(msg, /^bfw-round: 0$/m);
  assert.match(msg, /^bfw-cost-usd: 0\.05$/m);
  assert.match(readFileSync(join(s.fakes, "env.log"), "utf8"), /claudecode=$/m, "the worker isn't a child of the runner's session");

  const again = m.run(1);
  assert.doesNotMatch(again.out, /worker/, "a reported round isn't run again");
  rmSync(join(m.dir, ".bfw", "runner", "r1", "state"), { recursive: true });
  mkdirSync(join(m.dir, ".bfw", "runner", "r1", "state"));
  assert.doesNotMatch(m.run(1).out, /worker/, "nor when the runner lost its state: the report is on origin");

  const ran = s.run(["run", "--timeout-sec", "60"], "", { BFW_CLOUD_POLL_SEC: "0.2" });
  assert.equal(ran.code, 0, ran.err + ran.out);
  assert.equal(s.task("a").state, "merged");
  assert.equal(s.task("a").cost_usd, 0.06, "the worker's cost from the runner, and its review's");
  assert.ok(existsSync(join(s.integration, "a", "done.txt")));
  assert.ok(!remoteHas(s, "bfw/r1/a"), "the merged branch is gone from origin");
  assert.equal(onOrigin(s, "bfw/r1/runners", "queue/r1/a.json"), undefined, "off the runner's queue");
  assert.ok(!existsSync(join(s.dir, "worktrees", "a")), "the review checkout is gone");
  assert.match(m.run(1).out, /^a: released$/m);
  assert.ok(!existsSync(join(m.dir, ".bfw", "runner", "r1", "wt", "a")), "the runner dropped its worktree");

  // the audit holds on the runner's session until the lead has seen it archived, as for a cloud task
  const fin = s.run(["finish-run", "--discard", "test"]);
  assert.equal(fin.code, 1, fin.err);
  assert.deepEqual(fin.out.split("\n").filter(l => l.startsWith("left: ")).map(l => l.split(" ")[2]), ["asked"], fin.out);
  assert.match(fin.out, /runners: stopped/);
  assert.ok(!remoteHas(s, "bfw/r1/runners"));
  assert.match(fin.out, /asked\tarchive cloud session session_01run/);
  const last = m.run(1);
  assert.equal(last.code, 0);
  assert.match(last.out, /^bfw-runner: stopped$/m);
});

test("R4 a runner's worker that ends without a report fails the task, saying why", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runnerTask("a")] }));
  s.ok(["runners", "start", "--count", "1", "--approved", APPROVED]);
  const m = runnerMachine(s);
  s.mode("a", "noreport");
  s.ok(["start", "a"]);
  assert.match(m.run().out, /^a: reported failed$/m);
  s.ok(["poll"]);
  assert.equal(s.task("a").state, "failed");
  assert.match(s.task("a").reason, /runner: the worker ended without a bfw-report block/);
});

test("R5 a runner task's fix round goes back to its runner, which resumes the worker; the new report merges", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runnerTask("a")] }));
  s.ok(["runners", "start", "--count", "1", "--approved", APPROVED]);
  const m = runnerMachine(s);
  writeFileSync(join(s.fakes, "a.review"), "fix,pass");
  s.ok(["start", "a"]);
  m.run();
  const first = s.run(["run", "--timeout-sec", "3"], "", { BFW_CLOUD_POLL_SEC: "0.2" });
  assert.equal(first.code, 2, first.err + first.out);
  assert.match(first.out, /a: fix round given to runner r1/);
  assert.equal(s.task("a").rounds, 1);
  assert.equal(JSON.parse(onOrigin(s, "bfw/r1/runners", "queue/r1/a.json")!).round, 1);
  const fix = m.run();
  assert.match(fix.out, /^a: worker \d+ \(fix round, resumed\)$/m);
  assert.match(fix.out, /^a: reported done \(fix round\)$/m);
  assert.match(callsLog(s), /--resume sess-a-/);
  const second = s.run(["run", "--timeout-sec", "60"], "", { BFW_CLOUD_POLL_SEC: "0.2" });
  assert.equal(second.code, 0, second.err + second.out);
  assert.equal(s.task("a").state, "merged");
});

test("R6 stopping a runner task takes it off the queue, and its runner stops the worker and drops its worktree", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runnerTask("a")] }));
  s.ok(["runners", "start", "--count", "1", "--approved", APPROVED]);
  const m = runnerMachine(s);
  s.mode("a", "sleep");
  s.ok(["start", "a"]);
  assert.match(m.run(1).out, /^bfw-runner: working on a$/m);
  const pid = JSON.parse(readFileSync(join(m.dir, ".bfw", "runner", "r1", "state", "a.json"), "utf8")).pid as number;
  s.ok(["stop", "a"]);
  assert.equal(s.task("a").state, "blocked");
  assert.equal(onOrigin(s, "bfw/r1/runners", "queue/r1/a.json"), undefined);
  assert.match(m.run(1).out, /^a: released$/m);
  assert.throws(() => process.kill(pid, 0), "the worker is stopped");
  assert.ok(!existsSync(join(m.dir, ".bfw", "runner", "r1", "wt", "a")));
});

test("R7 the runner skips an assignment it can't trust, and keeps going", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runnerTask("a")] }));
  s.ok(["runners", "start", "--count", "1", "--approved", APPROVED]);
  const m = runnerMachine(s);
  s.ok(["start", "a"]);
  // a second assignment, written by hand, with a branch outside the run
  const other = join(s.root, "hand");
  sh(s.root, "git", "clone", "-q", "-b", "bfw/r1/runners", s.origin, other);
  sh(other, "git", "config", "user.email", "h@example.invalid");
  sh(other, "git", "config", "user.name", "h");
  const good = JSON.parse(readFileSync(join(other, "queue", "r1", "a.json"), "utf8"));
  writeFileSync(join(other, "queue", "r1", "x.json"), JSON.stringify({ ...good, task: "x", branch: "main" }));
  writeFileSync(join(other, "queue", "r1", "y.json"), "{not json");
  sh(other, "git", "add", "-A");
  sh(other, "git", "commit", "-qm", "hand");
  sh(other, "git", "push", "-q", "origin", "bfw/r1/runners");
  const r = m.run();
  assert.match(r.out, /^skipped queue\/r1\/x\.json: a branch outside bfw\/<run>\/$/m);
  assert.match(r.out, /^skipped queue\/r1\/y\.json: not JSON$/m);
  assert.match(r.out, /^a: reported done$/m);
  assert.ok(!remoteHas(s, "main-x"));
});

// ---------- cleanup is part of the run ----------

async function oneMerged() {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  return s;
}

test("F5 a merge commit carries the worker's report summary, so the conclusion stays in git", async () => {
  const s = await oneMerged();
  assert.match(sh(s.integration, "git", "log", "-1", "--format=%B"), /a done/);
});

test("F1 finish-run refuses while a task is running or in review", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  const r = s.run(["finish-run"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /a is review/);
});

test("F2 finish-run keeps an integration branch whose work isn't taken yet, with the reason, and the audit passes", async () => {
  const s = await oneMerged();
  const tip = sh(s.repo, "git", "rev-parse", "bfw/r1/main");
  const r = s.ok(["finish-run"]);
  assert.match(r.out, /kept\tbfw\/r1\/main at /);
  assert.match(r.out, /--discard/);
  assert.match(r.out, /squash/, "a squash merge never counts as merged: say what to do");
  assert.match(r.out, /audit: nothing left behind/);
  assert.equal(sh(s.repo, "git", "rev-parse", "bfw/r1/main"), tip, "the code is kept");
  assert.ok(!existsSync(s.integration), "the integration worktree is gone");
  assert.ok(!existsSync(join(s.repo, ".bfw", "current")));
  const summary = readFileSync(join(s.dir, "SUMMARY.md"), "utf8");
  assert.match(summary, /a done/);
  assert.match(summary, /merged/);
  assert.match(summary, new RegExp(tip.slice(0, 12)));

  const gone = s.run(["finish-run", "--discard"]);
  assert.equal(gone.code, 1, "a discard needs a reason");
  s.ok(["finish-run", "--discard", "a test run"]);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 1);
  assert.equal(s.ok(["finish-run"]).code, 0, "a second finish-run has nothing left to do");
});

test("F3 finish-run deletes the integration branch, here and on origin, once its work is in the main branch, and archives the cloud sessions", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  s.ok(["start", "c"]);
  s.ok(["attach", "c", "--session", "session_01abc"]);
  fakeCloud(s, "c");
  s.ok(["poll"]);
  s.ok(["merge", "c"]);
  s.ok(["finish", "c"]);
  assert.ok(!remoteHas(s, "bfw/r1/c"), "finish deletes the merged task branch on origin");
  assert.match(callsLog(s), /^-p .*archive_session.* --cloud session_01abc$/m, "and asks its session to archive itself");
  // the user takes the result
  sh(s.repo, "git", "merge", "-q", "--no-ff", "--no-edit", "bfw/r1/main");
  sh(s.repo, "git", "push", "-q", "origin", "main");
  const r = s.run(["finish-run"]);
  assert.match(r.out, /released\tbfw\/r1\/main on origin \(merged into origin\/main\)/);
  // asked isn't archived: the audit holds until the lead has seen the session go
  assert.equal(r.code, 1);
  assert.match(r.out, /left: .* asked cloud session session_01abc/);
  const session = s.ledger().find(x => x.kind === "cloud-session")!;
  assert.equal(spawnSync(process.execPath, [LEDGER, "released", session.id!, "--dir", s.dir]).status, 0);
  assert.match(spawnSync(process.execPath, [LEDGER, "audit", "--dir", s.dir], { encoding: "utf8" }).stdout, /audit: nothing left behind/);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 1);
  assert.ok(!remoteHas(s, "bfw/r1/main"));
  assert.ok(s.ledger().every(x => x.state === "released" || x.state === "gone"), JSON.stringify(s.ledger().filter(x => x.state !== "released" && x.state !== "gone")));
});

test("F6 finish-run judges bfw/<run>/main only against the main branch, never the checked-out branch, here or on origin", async () => {
  const s = withOrigin();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  // as for a run with cloud tasks, origin has the integration branch too
  sh(s.repo, "git", "push", "-q", "origin", "bfw/r1/main");
  const rid = spawnSync(process.execPath, [LEDGER, "plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/main", "--dir", s.dir], { encoding: "utf8" }).stdout.trim();
  spawnSync(process.execPath, [LEDGER, "live", rid, "--dir", s.dir]);
  sh(s.repo, "git", "checkout", "-q", "-b", "feature");
  sh(s.repo, "git", "merge", "-q", "--ff-only", "bfw/r1/main");
  const r = s.ok(["finish-run"]);
  assert.match(r.out, /kept\tbfw\/r1\/main at /);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 0, "kept here");
  assert.ok(remoteHas(s, "bfw/r1/main"), "kept on origin");
  const own = s.run(["finish-run", "--into", "bfw/r1/main"]);
  assert.equal(own.code, 1, "the run's own branch is no main branch");
  const sha = s.run(["finish-run", "--into", sh(s.repo, "git", "rev-parse", "bfw/r1/main")]);
  assert.equal(sha.code, 1, "--into names a branch, not a commit");
  assert.match(sha.err, /branch/);
  // the plain cleanup the lead or /bfw cleanup runs leaves it to finish-run too
  spawnSync(process.execPath, [LEDGER, "cleanup", "--apply", "--include-remote", "--dir", s.dir], { cwd: s.repo, encoding: "utf8" });
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 0);
  assert.ok(remoteHas(s, "bfw/r1/main"));
});

test("F8 with no main branch to judge against, finish-run keeps the result", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  sh(s.repo, "git", "branch", "-m", "main", "trunk");
  sh(s.repo, "git", "merge", "-q", "--ff-only", "bfw/r1/main");
  const r = s.ok(["finish-run"]);
  assert.match(r.out, /kept\tbfw\/r1\/main at /);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 0);
  assert.equal(s.ok(["finish-run", "--into", "trunk"]).code, 0);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 1, "--into names it");
});

test("F7 finish-run finds origin's main branch in a repo that wasn't cloned (no origin/HEAD)", async () => {
  const s = withOrigin();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  sh(s.repo, "git", "push", "-q", "origin", "bfw/r1/main:main");
  sh(s.repo, "git", "checkout", "-q", "-b", "elsewhere", "main");
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/remotes/origin/HEAD"], { cwd: s.repo }).status, 1);
  const r = s.ok(["finish-run"]);
  assert.match(r.out, /merged into origin\/main/);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 1);
});

test("F9 finish-run asks origin for its default branch instead of trusting a stale origin/HEAD", async () => {
  const s = withOrigin();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  sh(s.repo, "git", "push", "-q", "origin", "bfw/r1/main:refs/heads/old");
  sh(s.repo, "git", "fetch", "-q", "origin");
  sh(s.repo, "git", "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/old");
  const r = s.ok(["finish-run"]);
  assert.match(r.out, /kept\tbfw\/r1\/main at .*origin\/main/);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 0);
  const twice = s.run(["finish-run", "--into", "main", "--into", "old"]);
  assert.equal(twice.code, 1, "a flag given twice is an error");
});

// The cloud worker's fix round: more work on its branch, then a new report commit, pushed.
function fakeFix(s: ReturnType<typeof withOrigin>, id: string, { rewrite = false } = {}) {
  const clone = join(s.root, `cloud-${id}`);
  if (rewrite) sh(clone, "git", "reset", "-q", "--hard", "origin/bfw/r1/main");
  writeFileSync(join(clone, `${id}-fix.txt`), "fixed\n");
  sh(clone, "git", "add", "-A");
  sh(clone, "git", "commit", "-qm", `${id}: the fix`);
  const work = sh(clone, "git", "rev-parse", "HEAD");
  const report = JSON.stringify({ status: "done", summary: `${id} fixed`, verified_sha: work, checks: [], left_running: [] });
  sh(clone, "git", "commit", "-q", "--allow-empty", "-m", "bfw-report", "-m", "```bfw-report\n" + report + "\n```");
  sh(clone, "git", "push", "-q", ...(rewrite ? ["-f"] : []), "origin", `bfw/r1/${id}`);
  return work;
}

function cloudInReview(s: ReturnType<typeof withOrigin>) {
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  s.ok(["start", "c"]);
  s.ok(["attach", "c", "--session", "session_01abc"]);
  fakeCloud(s, "c");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "review");
}

test("F10 finish-run restores branches a worker deleted, at their recorded commits, and says so", async () => {
  const s = setUp();
  sh(s.repo, "git", "branch", "release");
  sh(s.repo, "git", "branch", "feature/x");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  const head = sh(s.repo, "git", "rev-parse", "main");
  s.ok(["add"], tasks("a"));
  s.mode("a", "script");
  writeFileSync(join(s.fakes, "a.sh"), "set -e\nmkdir -p a && echo ok > a/done.txt\ngit branch -D release\ngit branch -D feature/x\n");
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  const r = s.ok(["finish-run"]);
  assert.match(r.out, new RegExp(`restored release at ${head.slice(0, 12)}, which was deleted during the run`));
  assert.match(r.out, new RegExp(`restored feature/x at ${head.slice(0, 12)}, which was deleted during the run`));
  assert.equal(sh(s.repo, "git", "rev-parse", "refs/heads/release"), head);
  assert.equal(sh(s.repo, "git", "rev-parse", "refs/heads/feature/x"), head);
});

test("F10 finish-run reports a branch a worker rewound or moved sideways, and never moves it", async () => {
  const s = setUp();
  sh(s.repo, "git", "commit", "--allow-empty", "-qm", "two");
  const two = sh(s.repo, "git", "rev-parse", "main");
  const one = sh(s.repo, "git", "rev-parse", "main~1");
  const side = sh(s.repo, "git", "commit-tree", "main^{tree}", "-m", "unrelated");
  sh(s.repo, "git", "branch", "release", two);
  sh(s.repo, "git", "branch", "side", side);
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  s.ok(["add"], tasks("a"));
  s.mode("a", "script");
  writeFileSync(join(s.fakes, "a.sh"), "set -e\nmkdir -p a && echo ok > a/done.txt\ngit branch -f release main~1\ngit branch -f side main\n");
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  const r = s.ok(["finish-run", "--discard", "a test run"]);
  assert.match(r.out, new RegExp(`release moved during the run: was ${two.slice(0, 12)}, now ${one.slice(0, 12)}; check it`));
  assert.match(r.out, new RegExp(`side moved during the run: was ${side.slice(0, 12)}, now ${two.slice(0, 12)}; check it`));
  assert.equal(sh(s.repo, "git", "rev-parse", "refs/heads/release"), one, "left where the worker put it");
  assert.equal(sh(s.repo, "git", "rev-parse", "refs/heads/side"), two, "left where the worker put it");
});

test("F10 finish-run leaves alone a fast-forwarded branch, an unchanged one, and one created during the run", () => {
  const s = setUp();
  sh(s.repo, "git", "branch", "release");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  sh(s.repo, "git", "commit", "--allow-empty", "-qm", "two");
  sh(s.repo, "git", "branch", "-f", "release", "main");
  sh(s.repo, "git", "branch", "made-during", "main");
  const r = s.ok(["finish-run"]);
  assert.doesNotMatch(r.out, /restored|moved during/);
});

test("F10 a run with no branches.json finishes as before, saying nothing about branches", () => {
  const s = setUp();
  sh(s.repo, "git", "branch", "release");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  rmSync(join(s.dir, "branches.json"), { force: true });
  sh(s.repo, "git", "branch", "-D", "release");
  const r = s.ok(["finish-run"]);
  assert.doesNotMatch(r.out, /restored|moved during|deleted during/);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/release"], { cwd: s.repo }).status, 1);
});

test("F10 a branches.json edited during the run never moves or deletes an existing branch, and never stops finish-run", () => {
  const s = setUp();
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  const main = sh(s.repo, "git", "rev-parse", "main");
  sh(s.repo, "git", "branch", main); // a branch named like a sha
  const refs = () => sh(s.repo, "git", "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/").split("\n").filter(l => !l.startsWith("refs/heads/bfw/")).join("\n");
  for (const record of [`{"main": "${main}", "-m": "${main}"}`, `{"-D": "${main}"}`, `{"--force": "${main}"}`, `{"x..y": "${main}"}`, `{"zz": 123}`, `{"zz": "not-a-sha"}`, "{", "null", "[]"]) {
    const before = refs();
    writeFileSync(join(s.dir, "branches.json"), record);
    const r = s.run(["finish-run"]);
    assert.equal(r.code, 0, `${record}: ${r.err}`);
    assert.equal(refs(), before, `${record}: no branch moved, deleted or made`);
    assert.ok(existsSync(join(s.dir, "SUMMARY.md")), record);
  }
});

test("C11 a cloud task's fix round: the findings go into its session, and only a new report ends it", () => {
  const s = withOrigin();
  cloudInReview(s);
  s.ok(["fix", "c"], "the test for x is missing");
  assert.match(callsLog(s), /^-p [\s\S]*the test for x is missing[\s\S]* --cloud session_01abc$/m);
  assert.equal(s.task("c").state, "running");
  assert.equal(s.task("c").rounds, 1);
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "running", "the first round's report isn't the fix's");
  const work = fakeFix(s, "c");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "review");
  assert.equal(s.task("c").verified_sha, work);
  s.ok(["merge", "c"]);
  assert.ok(existsSync(join(s.integration, "c-fix.txt")));
  assert.equal(s.run(["fix", "c"], "again").code, 1, "one fix round");
});

test("C12 a fix round that rewrites the branch fails the task", () => {
  const s = withOrigin();
  cloudInReview(s);
  s.ok(["fix", "c"], "findings");
  fakeFix(s, "c", { rewrite: true });
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "failed");
  assert.match(s.task("c").reason ?? "", /rewr|history|force/);
});

test("C13 a fix that can't reach the session leaves the task in review", () => {
  const s = withOrigin();
  cloudInReview(s);
  writeFileSync(join(s.fakes, "cloud"), "sendfail");
  const r = s.run(["fix", "c"], "findings");
  assert.equal(r.code, 1);
  assert.match(r.err, /not signed in/);
  assert.equal(s.task("c").state, "review");
  assert.equal(s.task("c").rounds, 0);
});

test("C14 a fix round whose record is lost, or whose branch is deleted, fails the task with the reason", () => {
  for (const [how, why] of [["missing", /fix-base/], ["garbage", /fix-base/], ["deleted", /deleted|no longer on origin/]] as const) {
    const s = withOrigin();
    cloudInReview(s);
    s.ok(["fix", "c"], "findings");
    assert.equal(s.task("c").worker, "session_01abc", "the session stays on the board");
    const base = join(s.dir, "briefs", "c.fix-base");
    if (how === "missing") rmSync(base);
    if (how === "garbage") writeFileSync(base, "not a sha\n");
    if (how === "deleted") sh(s.root, "git", "--git-dir", s.origin, "update-ref", "-d", "refs/heads/bfw/r1/c");
    s.ok(["poll"]);
    assert.equal(s.task("c").state, "failed", how);
    assert.match(s.task("c").reason ?? "", why, how);
  }
});

test("C15 a send that hangs after delivering counts as sent, so a retry never sends the findings twice", () => {
  const s = withOrigin();
  cloudInReview(s);
  writeFileSync(join(s.fakes, "cloud"), "hang");
  const r = s.run(["fix", "c"], "findings", { BFW_SEND_TIMEOUT_SEC: "2" });
  assert.equal(r.code, 0, r.err);
  assert.match(r.err, /didn't exit|may not have/);
  assert.equal(s.task("c").state, "running");
  assert.equal(s.task("c").rounds, 1);
});

test("C16 two fixes at once send the findings once", async () => {
  const s = withOrigin();
  cloudInReview(s);
  writeFileSync(join(s.fakes, "cloud"), "slow");
  const one = () => new Promise<number | null>(done => {
    const p = spawn(process.execPath, [DRIVER, "fix", "c", "--dir", s.dir], { cwd: s.repo, env: s.env });
    p.stdin.end("findings");
    p.on("close", done);
  });
  const codes = await Promise.all([one(), one()]);
  assert.deepEqual(codes.sort(), [0, 1]);
  const sent = callsLog(s).split("\n").filter(l => / --cloud session_01abc$/.test(l));
  assert.equal(sent.length, 1);
  assert.equal(s.task("c").rounds, 1);
});

test("C17 a send timeout that isn't a positive number is refused before anything is sent", () => {
  for (const bad of ["abc", "0", "-5", "1e999"]) {
    const s = withOrigin();
    cloudInReview(s);
    const r = s.run(["fix", "c"], "findings", { BFW_SEND_TIMEOUT_SEC: bad });
    assert.equal(r.code, 1, bad);
    assert.match(r.err, /BFW_SEND_TIMEOUT_SEC/, bad);
    assert.equal(s.task("c").state, "review", bad);
    const log = join(s.fakes, "calls.log");
    assert.doesNotMatch(existsSync(log) ? readFileSync(log, "utf8") : "", /--cloud session_01abc/, bad);
  }
});

test("C18 start refuses a cloud task when the branch its session starts from doesn't allow it to archive itself", () => {
  const cases: Array<[string, unknown, boolean]> = [
    ["no rule", { permissions: { allow: ["Bash(ls:*)"] } }, false],
    ["denied too", { permissions: { allow: ["mcp__claude-code-remote__archive_session"], deny: ["mcp__claude-code-remote__archive_session"] } }, false],
    ["not JSON", "{ nope", false],
    ["no file", null, false],
    ["the server's tools", { permissions: { allow: ["mcp__claude-code-remote"] } }, true],
    ["a wildcard", { permissions: { allow: ["mcp__claude-code-remote__*"] } }, true],
    ["nested in an array", { permissions: { allow: [["mcp__claude-code-remote__archive_session"]] } }, false],
    ["with a BOM", "\uFEFF" + JSON.stringify({ permissions: { allow: ["mcp__claude-code-remote__archive_session"] } }), true],
    ["over 1 MiB", JSON.stringify({ permissions: { allow: ["mcp__claude-code-remote__archive_session"] }, pad: "x".repeat(1_500_000) }), true],
  ];
  for (const [name, settings, ok] of cases) {
    const s = withOrigin({ launch: true });
    if (settings === null) {
      sh(s.repo, "git", "rm", "-q", ".claude/settings.json");
      sh(s.repo, "git", "commit", "-qm", "no settings");
    } else allowArchive(s.repo, settings);
    sh(s.repo, "git", "push", "-q", "origin", "main");
    s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
    const r = s.run(["start", "c"]);
    if (ok) {
      assert.equal(r.code, 0, `${name}: ${r.err}`);
      continue;
    }
    assert.equal(r.code, 1, name);
    assert.match(r.err, /archive_session/, name);
    assert.match(r.err, /settings\.json/, name);
    assert.equal(s.task("c").state, "todo", `${name}: nothing claimed`);
    assert.ok(!remoteHas(s, "bfw/r1/main"), `${name}: nothing pushed`);
  }
});

test("C19 the rule must be on the lead's pushed branch too, since a session may start from it", () => {
  const s = withOrigin({ launch: true });
  sh(s.repo, "git", "checkout", "-q", "-b", "lead");
  allowArchive(s.repo, { permissions: { allow: [] } });
  sh(s.repo, "git", "push", "-q", "origin", "lead");
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const r = s.run(["start", "c"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /origin\/lead/);
});

test("C20 start refuses when origin's default branch can't be found, whatever the lead's branch allows", () => {
  const s = withOrigin({ launch: true });
  sh(s.root, "git", "--git-dir", s.origin, "symbolic-ref", "HEAD", "refs/heads/nope");
  sh(s.repo, "git", "checkout", "-q", "-b", "lead");
  sh(s.repo, "git", "push", "-q", "origin", "lead");
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const r = s.run(["start", "c"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /default branch/);
  assert.match(r.err, /archive_session/);
  assert.equal(s.task("c").state, "todo");
});

// ---------- D14-D17: what the fault and rewrite evals found ----------

test("D14 every worker round gets its task's done check, for the Stop hook", async () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: [{ id: "a", title: "a", files: ["a/**"], depends_on: [], done_check: "test -f a/done.txt && echo 'it''s \"done\"'", backend: "local", model: "haiku" }] }));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["fix", "a"], "again");
  await settle(s, ["a"]);
  const seen = readFileSync(join(s.fakes, "a.done-check"), "utf8").trim().split("\n");
  assert.deepEqual(seen, [s.task("a").done_check, s.task("a").done_check]);
});

const sessionIn = (file: string) => /"session_id":"([^"]+)"/.exec(readFileSync(file, "utf8"))?.[1];
const openIds = (s: ReturnType<typeof setUp>) => new Set(s.ledger().map(r => r.id));

test("D15 retry gives a blocked task a fresh worker on its own branch and worktree, earlier work kept", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.mode("a", "blocked");
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  assert.equal(s.task("a").state, "blocked");
  const earlier = sh(s.repo, "git", "rev-parse", "bfw/r1/a");
  writeFileSync(join(s.dir, "worktrees", "a", "wip.txt"), "left uncommitted\n");
  const before = openIds(s);
  s.ok(["retry", "a"]);
  assert.equal(s.task("a").state, "todo");
  s.mode("a", "done");
  s.ok(["start", "a"]);
  const added = s.ledger().filter(r => !before.has(r.id));
  assert.deepEqual(added.map(r => r.kind), ["process"], "no new branch, worktree or data record: only the new worker");
  const brief = readFileSync(join(s.dir, "briefs", "a.md"), "utf8");
  assert.match(brief, /earlier worker/i);
  assert.match(brief, /a done/, "why the last one stopped");
  await settle(s, ["a"]);
  assert.equal(s.task("a").state, "review", "the new worker's report is read, not the old one's");
  const head = s.task("a").verified_sha;
  assert.equal(spawnSync("git", ["merge-base", "--is-ancestor", earlier, head], { cwd: s.repo }).status, 0, "built on the earlier commits");
  assert.equal(sh(s.repo, "git", "show", `${head}:wip.txt`), "left uncommitted", "and on what it left uncommitted");
  // its fix round resumes the new worker's session, not the old one's
  s.ok(["fix", "a"], "one more thing");
  const calls = callsLog(s);
  const resumed = /--resume (\S+)/.exec(calls.slice(calls.lastIndexOf("-p ")))?.[1];
  assert.ok(resumed);
  assert.notEqual(resumed, sessionIn(join(s.dir, "workers", "a.jsonl")));
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  s.ok(["finish", "a"]);
  assert.ok(!existsSync(join(s.dir, "worktrees", "a")));
});

test("D15 retry restarts a failed task, and one whose worktree finish already removed", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a", "b"));
  s.mode("a", "noreport");
  s.mode("b", "blocked");
  s.ok(["start", "a"]);
  s.ok(["start", "b"]);
  await settle(s, ["a", "b"]);
  assert.equal(s.task("a").state, "failed");
  s.ok(["finish", "b"]);
  assert.ok(!existsSync(join(s.dir, "worktrees", "b")), "finish removed b's worktree");
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "-q", "refs/heads/bfw/r1/b"], { cwd: s.repo }).status, 0, "and kept its unmerged branch");
  for (const id of ["a", "b"]) {
    s.ok(["retry", id]);
    s.mode(id, "done");
    s.ok(["start", id]);
  }
  await settle(s, ["a", "b"]);
  for (const id of ["a", "b"]) {
    assert.equal(s.task(id).state, "review", id);
    s.ok(["merge", id]);
    s.ok(["finish", id]);
  }
  const left = s.ledger().filter(r => !["released", "gone"].includes(String(r.state)) && !String(r.path ?? r.name).includes("_integration") && r.name !== "bfw/r1/main");
  assert.deepEqual(left, [], "every record of both attempts released");
});

test("D15 retry refuses a task that isn't blocked or failed, and a cloud task; start refuses a retried task whose branch or worktree isn't the run's", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a", "b"));
  for (const id of ["a", "zz"]) assert.equal(s.run(["retry", id]).code, 1, `${id} is todo or missing`);
  const move = (id: string, to: string) => assert.equal(spawnSync(process.execPath, [BOARD, "move", "--dir", s.dir], { input: JSON.stringify({ id, to, reason: "x" }), encoding: "utf8" }).status, 0);
  move("a", "running");
  assert.equal(s.run(["retry", "a"]).code, 1, "running");
  // a cloud task's branch lives on origin, from its own session: retry is for local workers
  s.ok(["add"], JSON.stringify({ tasks: [{ id: "c", title: "c", files: ["c/**"], depends_on: [], done_check: "true", backend: "cloud", model: "haiku" }] }));
  move("c", "running");
  move("c", "failed");
  const cloud = s.run(["retry", "c"]);
  assert.equal(cloud.code, 1);
  assert.match(cloud.err, /cloud task/);
  // the worktree no longer on the task's branch, and that branch gone: not the run's to reuse
  s.mode("b", "blocked");
  s.ok(["start", "b"]);
  await settle(s, ["b"]);
  const wt = join(s.dir, "worktrees", "b");
  sh(wt, "git", "checkout", "-q", "--detach");
  sh(s.repo, "git", "branch", "-D", "bfw/r1/b");
  s.ok(["retry", "b"]);
  const before = openIds(s);
  const r = s.run(["start", "b"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /already exists|isn't/);
  assert.equal(s.task("b").state, "todo");
  assert.deepEqual(s.ledger().filter(x => !before.has(x.id)), [], "and creates nothing");
});

test("D16 drop retires a task that never started, with the reason", async () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: [
    { id: "a", title: "a", files: ["a/**"], depends_on: [], done_check: "test -f a/done.txt", backend: "local", model: "haiku" },
    { id: "b", title: "b", files: ["b/**"], depends_on: ["a"], done_check: "test -f b/done.txt", backend: "local", model: "haiku" },
  ] }));
  s.mode("a", "blocked");
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  for (const bad of [["drop", "b"], ["drop", "b", "--reason", " "], ["drop", "a", "--reason", "x"], ["drop", "zz", "--reason", "x"]]) assert.equal(s.run(bad).code, 1, bad.join(" "));
  s.ok(["drop", "b", "--reason", "a is blocked and won't be retried"]);
  assert.equal(s.task("b").state, "failed");
  assert.match(s.task("b").reason, /dropped.*a is blocked/);
  s.run(["finish-run", "--discard", "test"]); // keeps a's unmerged branch, so its audit fails
  assert.match(readFileSync(join(s.dir, "SUMMARY.md"), "utf8"), /\*\*b\*\* \(local, failed\)[\s\S]*reason: dropped: a is blocked/);
});

function sleeper(cwd: string, tty = false) {
  const p = tty
    ? spawn("script", process.platform === "darwin" ? ["-q", "/dev/null", "sleep", "60"] : ["-qec", "sleep 60", "/dev/null"], { cwd, detached: true, stdio: "ignore" })
    : spawn("sleep", ["60"], { cwd, detached: true, stdio: "ignore" });
  p.unref();
  return p.pid!;
}
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const reap = (...pids: number[]) => pids.forEach(p => { try { process.kill(-p, "SIGKILL"); } catch { try { process.kill(p, "SIGKILL"); } catch {} } });

test("D17 finish stops what a worker left running after it exited", { skip: !PS && "needs ps, which the sandbox blocks" }, async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.mode("a", "bgdone");
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  const child = Number(readFileSync(join(s.fakes, "child.pid"), "utf8"));
  try {
    assert.ok(alive(child), "the worker exited and left its child running");
    s.ok(["merge", "a"]);
    const r = s.ok(["finish", "a"]);
    await new Promise(res => setTimeout(res, 300));
    assert.ok(!alive(child), "finish stopped it");
    assert.match(r.out, /stop/);
  } finally {
    reap(child);
  }
});

test("D17 finish stops a process running in the worktree it removes, and nothing outside it", { skip: !PS && "needs ps, which the sandbox blocks" }, async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  const wt = join(s.dir, "worktrees", "a");
  const sibling = join(s.dir, "worktrees", "ab");
  mkdirSync(sibling);
  const inside = sleeper(join(wt, "a"));
  const near = sleeper(sibling);
  const repoRoot = sleeper(s.repo);
  try {
    await new Promise(res => setTimeout(res, 200));
    const r = s.ok(["finish", "a"]);
    await new Promise(res => setTimeout(res, 300));
    assert.ok(!alive(inside), "the server in the worktree was stopped");
    assert.match(r.out, new RegExp(`${inside}`), "and named");
    assert.ok(!existsSync(wt), "then the worktree removed");
    assert.ok(alive(near), "a folder that only starts with the same name is left alone");
    assert.ok(alive(repoRoot), "so is a process in the repo itself");
  } finally {
    reap(inside, near, repoRoot);
  }
});

test("D17 a process with a terminal in the worktree keeps it, named, instead of being stopped", { skip: (!PS || !PTY) && "needs ps and a pseudo-terminal, which the sandbox blocks" }, async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["merge", "a"]);
  const wt = join(s.dir, "worktrees", "a");
  const term = sleeper(wt, true);
  try {
    await new Promise(res => setTimeout(res, 500));
    const r = s.run(["finish", "a"]);
    assert.match(r.out, /kept.*terminal/);
    assert.ok(existsSync(wt), "the worktree stays");
    const shell = spawnSync("pgrep", ["-g", String(term)], { encoding: "utf8" }).stdout.trim().split("\n").map(Number).filter(Boolean);
    assert.ok(shell.some(alive), "and so does what runs in it");
  } finally {
    reap(term);
  }
});

test("D17 the audit names a process still running in the run's folder", { skip: !PS && "needs ps, which the sandbox blocks" }, async () => {
  const s = initialised();
  const audit = () => spawnSync(process.execPath, [LEDGER, "audit", "--dir", s.dir], { cwd: s.repo, encoding: "utf8" });
  const quiet = audit().stdout;
  assert.doesNotMatch(quiet, /runs in/);
  const pid = sleeper(s.integration);
  try {
    await new Promise(res => setTimeout(res, 200));
    const r = audit();
    assert.equal(r.status, 1);
    assert.match(r.stdout, new RegExp(`process ${pid}.*sleep.*runs in`));
  } finally {
    reap(pid);
  }
});

test("D15 a retried task with no earlier work gets no earlier-work section; one whose worktree went outside the ledger gets one record", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a", "b"));
  s.ok(["drop", "a", "--reason", "not needed"]);
  s.ok(["retry", "a"]);
  s.ok(["start", "a"]);
  assert.doesNotMatch(readFileSync(join(s.dir, "briefs", "a.md"), "utf8"), /Earlier work/, "nothing ran before, so nothing to build on");
  s.mode("b", "blocked");
  s.ok(["start", "b"]);
  await settle(s, ["a", "b"]);
  const wt = join(s.dir, "worktrees", "b");
  sh(s.repo, "git", "worktree", "remove", "--force", wt); // behind the ledger's back
  s.ok(["retry", "b"]);
  s.mode("b", "done");
  s.ok(["start", "b"]);
  const open = s.ledger().filter(r => r.kind === "worktree" && r.path === wt && !["released", "gone"].includes(String(r.state)));
  assert.equal(open.length, 1, "the vanished worktree's record is gone, not live beside the new one");
  await settle(s, ["b"]);
  assert.equal(s.task("b").state, "review");
});

test("D15 a branch the lead kept on purpose is still the run's to retry on", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.mode("a", "blocked");
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  s.ok(["finish", "a"]);
  const rec = s.ledger().find(r => r.kind === "branch" && r.name === "bfw/r1/a")!;
  const kept = spawnSync(process.execPath, [LEDGER, "kept", String(rec.id), "--reason", "looking at it", "--dir", s.dir], { cwd: s.repo, encoding: "utf8" });
  assert.equal(kept.status, 0, kept.stderr);
  s.ok(["retry", "a"]);
  s.mode("a", "done");
  s.ok(["start", "a"]);
  assert.match(readFileSync(join(s.dir, "briefs", "a.md"), "utf8"), /Earlier work/);
});

test("D17 the audit says it couldn't check for processes when ps can't run, instead of passing", () => {
  const s = initialised();
  const bin = join(s.root, "bin");
  mkdirSync(bin);
  for (const tool of ["git", "lsof"]) {
    const at = spawnSync("sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).stdout.trim();
    if (at) spawnSync("ln", ["-s", at, join(bin, tool)]);
  }
  const r = spawnSync(process.execPath, [LEDGER, "audit", "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: { ...process.env, PATH: bin } });
  assert.match(r.stdout, /couldn't check for processes/);
});

test("D18 the driver refuses to run inside the sandbox, before it changes anything", () => {
  const s = setUp();
  const r = s.run(["init", "--run", "r1", "--base", "main"], spec, { SANDBOX_RUNTIME: "1" });
  assert.equal(r.code, 1);
  assert.match(r.err, /inside Claude Code's sandbox/);
  assert.match(r.err, /bare command/);
  assert.ok(!existsSync(join(s.dir, "board.json")));
});

// ---------- R: pull-mode runs ----------
// `run` keeps the board's concurrency of workers busy, reviews each finished task with a fresh
// Haiku reviewer, merges what passes, releases it, and stops when it needs the lead.

const runSpec = (extra: Record<string, unknown> = {}) => JSON.stringify({ goal: "many features", done: ["all there"], out_of_scope: [], budget_usd: 50, ...extra });
const runTask = (id: string, deps: string[] = [], model = "haiku") => ({ id, title: id, files: [`${id}/**`], depends_on: deps, done_check: `test -f ${id}/done.txt`, backend: "local", model });

function runReady(extra: Record<string, unknown> = {}) {
  const s = setUp();
  s.ok(["init", "--run", "r1", "--base", "main"], runSpec(extra));
  writeFileSync(join(s.integration, "REVIEW.md"), "Check the edge cases.\n");
  s.ok(["commit", "--message", "review checklist"]);
  return s;
}
const drive = (s: ReturnType<typeof setUp>, ...more: string[]) => s.run(["run", ...more], "", { BFW_RUN_POLL_MS: "100" });
const reviews = (s: { fakes: string }) => callsLog(s).split("\n").filter(l => / --tools Read,Grep,Glob,Bash /.test(l));
const workerStarts = (s: { fakes: string }, id: string) => callsLog(s).split("\n").filter(l => / --tools Bash,/.test(l) && !/--resume/.test(l) && l.includes(`-- # Your task: ${id} (${id})`)).length;
// Reruns while the run stops for the lead before slower tasks are done, up to 5 times.
function driveUntil(s: ReturnType<typeof setUp>, done: () => boolean): Run {
  let r = drive(s);
  for (let i = 0; i < 5 && !done(); i++) r = drive(s);
  return r;
}
const openFor = (s: ReturnType<typeof setUp>, id: string) => s.ledger().filter(r => !["released", "gone"].includes(String(r.state)) && (r.task === id || String(r.path ?? "").endsWith(`/worktrees/${id}`) || r.name === `bfw/r1/${id}`));

test("R1 run keeps picking up tasks, reviews each with a fresh Haiku reviewer in a checkout of its own, merges and releases it, and ends when all are merged", () => {
  const s = runReady({ concurrency: 2 });
  s.ok(["add"], JSON.stringify({ tasks: ["a", "b", "c", "d"].map(id => runTask(id)) }));
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  assert.match(r.out, /all 4 tasks merged/);
  for (const id of ["a", "b", "c", "d"]) {
    assert.equal(s.task(id).state, "merged", id);
    assert.ok(existsSync(join(s.integration, id, "done.txt")), `${id} merged into the integration branch`);
    assert.deepEqual(openFor(s, id), [], `${id}'s worktree, branch, data and processes are released`);
    assert.ok(!existsSync(join(s.dir, "worktrees", id)));
  }
  const rev = reviews(s);
  assert.equal(rev.length, 4, "one reviewer per task");
  for (const l of rev) {
    const args = l.split(" -- ")[0]!;
    assert.match(args, /--model haiku/);
    assert.match(args, /--tools Read,Grep,Glob,Bash --allowedTools Read,Grep,Glob,Bash --disallowedTools Bash\(git push \*\),Bash\(gh \*\) --max-budget-usd 2$/);
    assert.doesNotMatch(args, /acceptEdits|bypass|Edit|Write/);
  }
  // what a reviewer writes stays in its checkout, which goes with its verdict
  assert.deepEqual(readFileSync(join(s.fakes, "review-cwd.log"), "utf8").trim().split("\n").sort(), ["a", "b", "c", "d"].map(id => join(s.dir, "scratch", `review-${id}`)));
  assert.match(readFileSync(join(s.fakes, "review-env.log"), "utf8"), /^task=a check=$/m, "a worker to the Stop hook and the driver, with no check to run");
  assert.ok(!existsSync(join(s.dir, "scratch", "review-a")));
  assert.equal(readFileSync(join(s.integration, "README"), "utf8"), "hello\n");
  // the prompt spans lines: the reviewer gets the brief, REVIEW.md from the integration branch,
  // and the task's diff
  assert.match(callsLog(s), /You review task a\b[\s\S]*?test -f a\/done\.txt[\s\S]*?Check the edge cases[\s\S]*?\+\+\+ b\/a\/done\.txt/);
  assert.equal(s.board().cost_usd, 0.24, "workers' and reviewers' cost both count");
});

test("R1 run starts a task once the task it depends on has merged, in the same run", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b", ["a"]), runTask("c", ["b"])] }));
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  for (const id of ["a", "b", "c"]) assert.equal(s.task(id).state, "merged");
  assert.ok(existsSync(join(s.integration, "c", "done.txt")));
});

test("R2 a review that finds problems gets the worker its fix round, then a fresh review; a second failing review blocks the task for the lead", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  writeFileSync(join(s.fakes, "a.review"), "fix,pass");
  writeFileSync(join(s.fakes, "b.review"), "fix,fix");
  const r = driveUntil(s, () => s.task("a").state === "merged" && s.task("b").state === "blocked");
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("a").state, "merged");
  assert.equal(s.task("a").rounds, 1);
  assert.match(callsLog(s), /--resume[^\n]*\n[\s\S]*?- a misses the edge case/, "the findings go to a's worker");
  assert.equal(s.task("b").state, "blocked");
  assert.match(s.task("b").reason, /review.*b misses the edge case/);
  assert.match(r.out + r.err, /b: blocked/);
  assert.equal(reviews(s).length, 4, "a fresh reviewer for each review");
  assert.ok(existsSync(join(s.dir, "worktrees", "b")), "a blocked task keeps its worktree for the lead");
});

test("R2 a reviewer that gives no verdict, or exits without a result, blocks the task", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  writeFileSync(join(s.fakes, "a.review"), "garbled");
  writeFileSync(join(s.fakes, "b.review"), "noreport");
  const r = driveUntil(s, () => s.task("a").state === "blocked" && s.task("b").state === "blocked");
  assert.equal(r.code, 2, r.err + r.out);
  assert.match(s.task("a").reason, /review/);
  assert.equal(s.task("a").state, "blocked");
  assert.equal(s.task("b").state, "blocked");
  assert.match(s.task("b").reason, /review/);
});

test("R3 a worker that stops (too big) waits for the lead while the rest finish; retry --model gives it a Sonnet worker and the next run carries on", () => {
  const s = runReady({ concurrency: 3 });
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  s.mode("a", "blocked");
  s.mode("b", "slow");
  const r = drive(s);
  assert.equal(r.code, 2, r.err + r.out);
  assert.match(r.out, /needs the lead[\s\S]*a: blocked/);
  assert.equal(s.task("b").state, "merged", "the run finished b before waking the lead");
  for (const bad of [["retry", "a", "--model", " "]]) assert.equal(s.run(bad).code, 1, bad.join(" "));
  s.ok(["retry", "a", "--model", "sonnet"]);
  assert.equal(s.task("a").model, "sonnet");
  s.mode("a", "done");
  const again = drive(s);
  assert.equal(again.code, 0, again.err + again.out);
  assert.equal(s.task("a").state, "merged");
  assert.ok(callsLog(s).split("\n").some(l => l.includes("--model sonnet") && l.includes("-- # Your task: a (a)")), "a's next worker runs on Sonnet");
  assert.equal(workerStarts(s, "b"), 1, "the second run didn't start b again");
});

test("R4 resolve: work the lead did itself on the integration branch merges the task, and its dependents start", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b", ["a"]), runTask("c")] }));
  s.mode("a", "blocked");
  const r = driveUntil(s, () => s.task("c").state === "merged");
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("a").state, "blocked");
  for (const bad of [["resolve", "a"], ["resolve", "a", "--reason", " "], ["resolve", "b", "--reason", "x"], ["resolve", "c", "--reason", "x"], ["resolve", "zz", "--reason", "x"]]) assert.equal(s.run(bad).code, 1, bad.join(" "));
  mkdirSync(join(s.integration, "a"));
  writeFileSync(join(s.integration, "a", "done.txt"), "by the lead\n");
  const dirty = s.run(["resolve", "a", "--reason", "did it myself"]);
  assert.equal(dirty.code, 1, "uncommitted work isn't resolved");
  assert.match(dirty.err, /uncommitted/);
  s.ok(["commit", "--message", "a, by the lead"]);
  s.ok(["resolve", "a", "--reason", "did it myself"]);
  assert.equal(s.task("a").state, "merged");
  assert.match(s.task("a").summary, /done by the lead: did it myself/);
  const again = drive(s);
  assert.equal(again.code, 0, again.err + again.out);
  assert.equal(s.task("b").state, "merged");
  assert.ok(!existsSync(join(s.dir, "worktrees", "a")), "the resolved task's worktree is released");
  assert.deepEqual(openFor(s, "a").map(r => `${r.kind} ${r.state} ${r.reason}`), ["branch kept unmerged"], "its unmerged branch is kept, as cleanup keeps any");
});

test("R5 one run at a time: a second is refused while the first holds the run, and a dead one's claim is taken over", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  writeFileSync(join(s.dir, "run.pid"), `${process.pid}\n`);
  const r = drive(s);
  assert.equal(r.code, 1);
  assert.match(r.err, /already running/);
  assert.equal(s.task("a").state, "todo", "it started nothing");
  writeFileSync(join(s.dir, "run.pid"), "999999\n");
  const ok = drive(s);
  assert.equal(ok.code, 0, ok.err + ok.out);
  assert.ok(!existsSync(join(s.dir, "run.pid")), "the claim goes when the run ends");
});

test("R6 run with nothing to do says so; with only a budget left it stops starting and says why", () => {
  const s = runReady({ budget_usd: 0.05 });
  const empty = drive(s);
  assert.equal(empty.code, 0);
  assert.match(empty.out, /nothing to do/);
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b", ["a"])] }));
  const r = drive(s);
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("a").state, "merged");
  assert.equal(s.task("b").state, "todo");
  assert.match(r.out, /budget/);
});

test("R7 a rerun never reviews a task twice: a reviewer still working is waited on, not replaced", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  writeFileSync(join(s.fakes, "a.review"), "sleep");
  const first = drive(s, "--timeout-sec", "2");
  assert.equal(first.code, 2, first.err + first.out);
  assert.match(first.out, /still working/);
  const second = drive(s, "--timeout-sec", "1");
  assert.equal(second.code, 2);
  assert.equal(reviews(s).length, 1, "one reviewer");
  const proc = s.ledger().find(r => r.kind === "process" && r.task === "a" && r.state === "live");
  if (proc) reap(Number(proc.pid));
});

test("R8 run leaves cloud and subagent tasks to the lead, and says so", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("m"), backend: "subagent" }, runTask("a")] }));
  const r = drive(s);
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("a").state, "merged");
  assert.equal(s.task("m").state, "todo");
  assert.match(r.out, /m: a subagent task/);
});

test("R9 init refuses while the setup's judged files aren't committed, since workers start from the commit", () => {
  const s = setUp();
  writeFileSync(join(s.repo, "scripts", "check.sh"), "#!/bin/sh\nexit 0\n");
  const r = s.run(["init", "--run", "r1", "--base", "main"], spec);
  assert.equal(r.code, 1);
  assert.match(r.err, /commit[\s\S]*scripts\/check\.sh/);
  sh(s.repo, "git", "checkout", "-q", "--", "scripts/check.sh");
  mkdirSync(join(s.repo, ".claude"));
  writeFileSync(join(s.repo, ".claude", "settings.json"), "{}\n");
  const u = s.run(["init", "--run", "r1", "--base", "main"], spec);
  assert.equal(u.code, 1, "an untracked settings file counts too");
  assert.match(u.err, /\.claude\/settings\.json/);
  assert.ok(!existsSync(join(s.dir, "board.json")));
});

test("R10 init reuses the name of a finished run, moving its folder aside; an unfinished one still refuses", () => {
  const s = setUp();
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  const live = s.run(["init", "--run", "r1", "--base", "main"], spec);
  assert.equal(live.code, 1, "a live run keeps its name");
  s.ok(["finish-run", "--discard", "test"]);
  const r = s.ok(["init", "--run", "r1", "--base", "main"], spec);
  assert.match(r.out, /r1\.1/);
  assert.ok(existsSync(join(s.repo, ".bfw", "r1.1", "SUMMARY.md")), "the old run's conclusions are kept");
  assert.equal(s.board().tasks.length, 0);
});

test("R11 the worker brief sends a task that's too big back to the lead instead of splitting it", () => {
  const brief = readFileSync(new URL("../skills/worker/brief.md", import.meta.url), "utf8");
  assert.match(brief, /too big[\s\S]*`blocked`/);
  assert.doesNotMatch(brief, /report `split`/);
});

test("R12 a fix round that can't start (no session to resume) blocks the task, and a rerun doesn't count the review twice", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  s.mode("a", "nosession");
  writeFileSync(join(s.fakes, "a.review"), "fix");
  const r = drive(s);
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("a").state, "blocked");
  assert.match(s.task("a").reason, /fix round/);
  assert.equal(s.board().cost_usd, 0.06);
});

test("R13 a poll interval that isn't a positive number falls back to the default instead of waiting forever", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  writeFileSync(join(s.fakes, "a.review"), "sleep");
  const t0 = Date.now();
  const r = s.run(["run", "--timeout-sec", "1"], "", { BFW_RUN_POLL_MS: "soon" });
  assert.equal(r.code, 2, r.err + r.out);
  assert.ok(Date.now() - t0 < 15_000);
  for (const p of s.ledger().filter(x => x.kind === "process" && x.task === "a" && x.state === "live")) reap(Number(p.pid));
});

// ---------- W: fixes from the blog port run ----------

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test("W1 the spec's install runs in the integration worktree at init, in each task's worktree before its worker, in its reviewer's checkout, and in the integration worktree before each merge's check", () => {
  const s = runReady({ install: `pwd >> "$BFW_FAKE_DIR/install.log"` });
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  const log = readFileSync(join(s.fakes, "install.log"), "utf8").split("\n").filter(Boolean);
  assert.deepEqual(log, [s.integration, join(s.dir, "worktrees", "a"), join(s.dir, "scratch", "review-a"), s.integration]);
});

test("W1 an install that fails stops the task: before its worker it fails, before a merge it blocks, and the integration worktree stays clean", () => {
  const bad = setUp();
  assert.equal(bad.run(["init", "--run", "r1", "--base", "main"], runSpec({ install: " " })).code, 1, "an empty install is refused");
  // each install passes at init (no "ready" file yet), and fails as the test needs after
  const s = runReady({ install: `[ -f "$BFW_FAKE_DIR/ready" ] || exit 0; case "$PWD" in *_integration) echo no lockfile; exit 7;; esac; [ -f "$BFW_FAKE_DIR/noinstall" ] && exit 9; exit 0` });
  writeFileSync(join(s.fakes, "ready"), "");
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  const r = driveUntil(s, () => s.task("a").state === "blocked" && s.task("b").state === "blocked");
  assert.equal(r.code, 2, r.err + r.out);
  assert.match(s.task("a").reason, /install failed[\s\S]*no lockfile/);
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  assert.ok(!existsSync(join(s.integration, "a")), "nothing merged");
  const t = runReady({ install: `[ -f "$BFW_FAKE_DIR/ready" ] || exit 0; exit 9` });
  writeFileSync(join(t.fakes, "ready"), "");
  t.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  const r2 = drive(t);
  assert.equal(r2.code, 2, r2.err + r2.out);
  assert.equal(t.task("a").state, "failed");
  assert.match(t.task("a").reason, /couldn't start: .*install/);
  assert.equal(workerStarts(t, "a"), 0, "no worker started");
});

test("W2 run waits for the tasks still working before it wakes the lead, and names every task that needs it", () => {
  const s = runReady({ concurrency: 3 });
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b"), runTask("c"), runTask("d", ["a"])] }));
  s.mode("a", "blocked");
  s.mode("b", "slow");
  s.mode("c", "blocked");
  const r = drive(s);
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("b").state, "merged");
  assert.match(r.out, /needs the lead:\n(?:.*\n)*  a: blocked/);
  assert.match(r.out, /needs the lead:\n(?:.*\n)*  c: blocked/);
  assert.equal(s.task("d").state, "todo");
});

test("W3 a retried task's branch is brought up to date with the integration branch, the last worker's uncommitted work in a commit", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  s.mode("a", "blocked");
  drive(s);
  assert.equal(s.task("a").state, "blocked");
  writeFileSync(join(s.dir, "worktrees", "a", "README"), "half done\n");
  writeFileSync(join(s.integration, "lead.txt"), "a fix on main\n");
  s.ok(["commit", "--message", "the lead's fix"]);
  const fixCommit = sh(s.integration, "git", "rev-parse", "HEAD");
  s.ok(["retry", "a", "--note", "the build is fixed on main now"]);
  s.mode("a", "done");
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  assert.equal(s.task("a").state, "merged");
  assert.equal(sh(s.integration, "git", "merge-base", "--is-ancestor", fixCommit, "HEAD^2"), "", "the worker's branch held the lead's fix");
  assert.match(sh(s.integration, "git", "log", "--format=%s", "HEAD^2"), /what the last worker left uncommitted/);
  assert.equal(readFileSync(join(s.integration, "README"), "utf8"), "half done\n");
  const brief = readFileSync(join(s.dir, "briefs", "a.md"), "utf8");
  assert.match(brief, /the build is fixed on main now/);
  assert.match(brief, /brought up to date with bfw\/r1\/main/);
});

test("W3 a retried branch that conflicts with the integration branch fails to start, the rebase undone", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  s.mode("a", "blocked");
  drive(s);
  const wt = join(s.dir, "worktrees", "a");
  const tip = sh(wt, "git", "rev-parse", "HEAD");
  mkdirSync(join(s.integration, "a"));
  writeFileSync(join(s.integration, "a", "done.txt"), "the lead's version\n");
  s.ok(["commit", "--message", "a, differently"]);
  s.ok(["retry", "a"]);
  const r = drive(s);
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("a").state, "failed");
  assert.match(s.task("a").reason, /up to date[\s\S]*a\/done\.txt/);
  assert.equal(sh(wt, "git", "rev-parse", "HEAD"), tip, "the branch is where it was");
  assert.equal(sh(wt, "git", "status", "--porcelain"), "");
  assert.ok(!existsSync(join(sh(wt, "git", "rev-parse", "--git-dir"), "rebase-merge")), "no rebase left in progress");
  assert.equal(workerStarts(s, "a"), 1);
});

test("W4 a reviewer's findings written as objects get the fix round, not a block", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  writeFileSync(join(s.fakes, "a.review"), "fixobj,pass");
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  assert.equal(s.task("a").rounds, 1);
  assert.match(callsLog(s), /--resume[^\n]*\n[\s\S]*?- a\/done\.txt:1: says ok, should say done/);
});

test("W5 retry --note reaches the next worker's brief; a blank note is refused", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  s.mode("a", "blocked");
  drive(s);
  assert.equal(s.run(["retry", "a", "--note", "  "]).code, 1);
  assert.equal(s.task("a").state, "blocked");
  s.ok(["retry", "a", "--note", "use the helper in lib/"]);
  s.mode("a", "done");
  drive(s);
  assert.match(readFileSync(join(s.dir, "briefs", "a.md"), "utf8"), /The lead's note: use the helper in lib\//);
});

test("W5 edit changes a waiting task's done check and dependencies, with the board's rules", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b", ["a"]), runTask("c")] }));
  for (const bad of [
    ["edit", "b"],
    ["edit", "b", "--depends-on", "zz"],
    ["edit", "b", "--depends-on", "b"],
    ["edit", "a", "--depends-on", "b"],
    ["edit", "b", "--done-check", " "],
    ["edit", "zz", "--done-check", "true"],
  ])
    assert.equal(s.run(bad).code, 1, bad.join(" "));
  s.ok(["edit", "b", "--depends-on", "", "--done-check", "test -f b/done.txt && test -f README"]);
  assert.deepEqual(s.task("b").depends_on, []);
  assert.equal(s.task("b").done_check, "test -f b/done.txt && test -f README");
  s.ok(["edit", "c", "--depends-on", "a, b, a"]);
  assert.deepEqual(s.task("c").depends_on, ["a", "b"], "a repeated id once");
  assert.equal(s.run(["edit", "c", "--depends-on", " , "]).code, 1, "a list of blanks isn't \"none\"");
  assert.deepEqual(s.task("c").depends_on, ["a", "b"]);
  s.mode("a", "blocked");
  const r = drive(s);
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("b").state, "merged", "b no longer waits for a");
  assert.equal(s.run(["edit", "b", "--done-check", "true"]).code, 1, "a merged task isn't edited");
  s.ok(["edit", "a", "--done-check", "test -f a/done.txt"]);
});

test("W6 merge takes a task blocked at its merge again, once the lead fixed what failed; not one its worker blocked", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), done_check: `test -f "$BFW_FAKE_DIR/env-ok" && test -f a/done.txt` }, runTask("b")] }));
  s.mode("b", "blocked");
  const r = driveUntil(s, () => s.task("a").state === "blocked" && s.task("b").state === "blocked");
  assert.equal(r.code, 2, r.err + r.out);
  assert.match(s.task("a").reason, /done_check failed after merging/);
  const no = s.run(["merge", "b"]);
  assert.equal(no.code, 1);
  assert.match(no.err, /retry it/);
  writeFileSync(join(s.fakes, "env-ok"), "");
  s.ok(["merge", "a"]);
  assert.equal(s.task("a").state, "merged");
  s.ok(["finish", "a"]);
  assert.deepEqual(openFor(s, "a"), []);
});

test("W7 what a done check leaves running is stopped when the merge's check ends", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), done_check: `sleep 60 & echo $! > "$BFW_FAKE_DIR/left.pid"; (sleep 61 &); test -f a/done.txt` }] }));
  const t0 = Date.now();
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  assert.ok(Date.now() - t0 < 30_000, "the merge didn't wait for the check's leftovers");
  const pid = Number(readFileSync(join(s.fakes, "left.pid"), "utf8"));
  assert.ok(!isAlive(pid), `the check's child ${pid} still runs`);
});

test("W8 the reviewer is told the run's base, to read files as they were with git show", () => {
  const s = runReady();
  const base = sh(s.repo, "git", "rev-parse", "main");
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  drive(s);
  assert.match(callsLog(s), new RegExp(`You review task a\\b[\\s\\S]*?git show ${base}:`));
});

test("W6 merge refuses a task its reviewer blocked, or whose fix round ended blocked: only a block at the merge is tried again", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  writeFileSync(join(s.fakes, "a.review"), "fix,fix");
  writeFileSync(join(s.fakes, "b.review"), "fix");
  const r = driveUntil(s, () => s.task("a").state === "blocked" && s.task("b").state === "merged");
  assert.equal(r.code, 2, r.err + r.out);
  assert.match(s.task("a").reason, /review after the fix round/);
  const no = s.run(["merge", "a"]);
  assert.equal(no.code, 1, no.out);
  assert.equal(s.task("a").state, "blocked");
  assert.ok(!existsSync(join(s.integration, "a")), "nothing the reviewer rejected merged");
});

test("W7 a check that ignores SIGTERM is killed when its time runs out", () => {
  const src = readFileSync(DRIVER, "utf8");
  const wrapper = eval(/const GROUP_SH = (`[\s\S]*?`);/.exec(src)![1]!) as string;
  const dir = mkdtempSync(join(tmpdir(), "bfw-group-"));
  roots.push(dir);
  const pidFile = join(dir, "pid");
  const r = spawnSync("sh", ["-c", wrapper, "sh", `trap '' TERM; sleep 30 & echo $! > '${pidFile}'; wait`], { encoding: "utf8", timeout: 1500 });
  assert.ok(r.error, "it timed out");
  spawnSync("sleep", ["2"]);
  const pid = Number(readFileSync(pidFile, "utf8"));
  assert.ok(!isAlive(pid), `the check's ${pid} outlived the timeout`);
});

test("W9 files an earlier build left in the integration worktree, which a task's .gitignore stops hiding, are set aside instead of failing its merge", () => {
  const s = runReady();
  writeFileSync(join(s.integration, ".gitignore"), ".bfw/\ndist/\n");
  s.ok(["commit", "--message", "ignore dist"]);
  mkdirSync(join(s.integration, "dist", "sub"), { recursive: true });
  writeFileSync(join(s.integration, "dist", "sub", "old.js"), "built\n");
  writeFileSync(join(s.fakes, "a.sh"), `printf '.bfw/\\n' > .gitignore; mkdir -p a; echo ok > a/done.txt\n`);
  s.mode("a", "script");
  // the check fails on any untracked file, as prettier --check . fails on a stray build
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), files: ["a/**", ".gitignore"], done_check: `test -f a/done.txt && test -z "$(git ls-files --others --exclude-standard)"` }] }));
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  assert.equal(s.task("a").state, "merged");
  assert.ok(!existsSync(join(s.integration, "dist", "sub", "old.js")), "the leftover left the integration worktree");
  const aside = join(s.dir, "leftovers", "a", "dist", "sub", "old.js");
  assert.equal(readFileSync(aside, "utf8"), "built\n", "set aside, not deleted");
  assert.match(r.out, /set aside 1 file[\s\S]*dist\/sub\/old\.js/);
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
});

test("W10 the reviewer's diff leaves out lockfiles, and says which changed", () => {
  const s = runReady();
  writeFileSync(join(s.fakes, "a.sh"), `mkdir -p a/sub; echo ok > a/done.txt; echo LOCKMARKER > pnpm-lock.yaml; echo LOCKMARKER > a/sub/yarn.lock; echo CODEMARKER > a/code.ts\n`);
  s.mode("a", "script");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), files: ["a/**", "pnpm-lock.yaml"] }] }));
  assert.equal(drive(s).code, 0);
  const prompt = callsLog(s).split("You review task a")[1] ?? "";
  assert.match(prompt, /CODEMARKER/);
  assert.doesNotMatch(prompt, /LOCKMARKER/);
  assert.match(prompt, /Lockfiles left out of this diff: (pnpm-lock\.yaml, a\/sub\/yarn\.lock|a\/sub\/yarn\.lock, pnpm-lock\.yaml)/);
});

test("W11 status and the run's summary split the cost between workers and reviewers", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  assert.equal(drive(s).code, 0);
  const b = s.board();
  assert.equal(b.cost_usd, 0.12);
  assert.equal(b.review_usd, 0.02);
  assert.equal(s.task("a").review_usd, 0.01);
  const st = spawnSync(process.execPath, [BOARD, "status", "--dir", s.dir], { encoding: "utf8" });
  assert.match(st.stdout, /run r1: \$0\.12 \(workers \$0\.10, reviewers \$0\.02\)/);
  s.ok(["finish-run"]);
  assert.match(readFileSync(join(s.dir, "SUMMARY.md"), "utf8"), /Cost: \$0\.12 \(workers \$0\.1, reviewers \$0\.02\)/);
});

test("W12 the worker's brief carries the Working here section of the integration branch's BRUTE_FORCE_WALL.md, and only that", () => {
  const s = runReady();
  writeFileSync(join(s.integration, "BRUTE_FORCE_WALL.md"), "# bfw\n\n## Kind\n\nKINDMARK\n\n## Working here\n\n- One test file: `make t FILE=...`.\n- In the sandbox, the tool needs `TOOL_HOME=$TMPDIR/tool`.\n\n## Routing\n\nROUTEMARK\n");
  s.ok(["commit", "--message", "notes"]);
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  assert.equal(drive(s).code, 0);
  const brief = callsLog(s).split("-- # Your task: a (a)")[1]?.split("You review task")[0] ?? "";
  assert.match(brief, /## Working in this repo[\s\S]*make t FILE=[\s\S]*TOOL_HOME=\$TMPDIR\/tool/);
  assert.doesNotMatch(brief, /KINDMARK|ROUTEMARK/);
});

test("W12 with no BRUTE_FORCE_WALL.md, or no Working here section, the brief has no such section", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  assert.equal(drive(s).code, 0);
  assert.doesNotMatch(callsLog(s), /Working in this repo|\{\{WORKING_HERE\}\}/);
});

test("W13 a merge that changes files an earlier merged task owns reruns that task's done check too, and blocks if it now fails", () => {
  const s = runReady();
  const aCheck = `echo run >> "$BFW_FAKE_DIR/a-checks"; grep -q ok a/done.txt`;
  writeFileSync(join(s.fakes, "b.sh"), `mkdir -p b; echo ok > b/done.txt; echo note > a/extra.txt\n`);
  writeFileSync(join(s.fakes, "c.sh"), `mkdir -p c; echo ok > c/done.txt; echo bad > a/done.txt\n`);
  s.mode("b", "script");
  s.mode("c", "script");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), done_check: aCheck }, { ...runTask("b", ["a"]), files: ["b/**", "a/extra.txt"] }, { ...runTask("c", ["b"]), files: ["c/**", "a/done.txt"] }] }));
  const r = driveUntil(s, () => s.task("c").state === "blocked");
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("b").state, "merged", "b changed a's files without breaking a's check");
  assert.equal(s.task("c").state, "blocked");
  assert.equal(s.task("c").blocked_at, "merge");
  assert.match(s.task("c").reason, /a\/done\.txt[\s\S]*\ba\b[\s\S]*done_check/);
  const runs = readFileSync(join(s.fakes, "a-checks"), "utf8").trim().split("\n").length;
  assert.equal(runs, 3, "a's check ran at a's merge, b's and c's");
  assert.equal(readFileSync(join(s.integration, "a", "done.txt"), "utf8"), "ok\n", "c's change didn't merge");
});

test("W14 the reviewer is told that editing content, data or fixtures to make a check pass is a failure, and its prompt is kept beside its log", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  assert.equal(drive(s).code, 0);
  assert.match(callsLog(s), /You review task a\b[\s\S]*?content, data or test fixtures changed to make a check pass/);
  const kept = readFileSync(join(s.dir, "workers", "a.review0.prompt.md"), "utf8");
  assert.match(kept, /^You review task a\b/);
  assert.match(kept, /\+\+\+ b\/a\/done\.txt/);
});

test("W15 finish-run deletes the build output merges set aside, and keeps and names what isn't rebuildable", () => {
  const s = runReady();
  writeFileSync(join(s.integration, ".gitignore"), ".bfw/\ndist/\nnotes.txt\n");
  s.ok(["commit", "--message", "ignore dist"]);
  mkdirSync(join(s.integration, "dist", "sub"), { recursive: true });
  writeFileSync(join(s.integration, "dist", "sub", "old.js"), "built\n");
  writeFileSync(join(s.integration, "notes.txt"), "mine\n");
  writeFileSync(join(s.fakes, "a.sh"), `printf '.bfw/\\n' > .gitignore; mkdir -p a; echo ok > a/done.txt\n`);
  s.mode("a", "script");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), files: ["a/**", ".gitignore"] }] }));
  assert.equal(drive(s).code, 0);
  const aside = join(s.dir, "leftovers", "a");
  assert.ok(existsSync(join(aside, "dist", "sub", "old.js")) && existsSync(join(aside, "notes.txt")));
  const r = s.run(["finish-run"]);
  assert.ok(!existsSync(join(aside, "dist")), "rebuildable output deleted");
  assert.equal(readFileSync(join(aside, "notes.txt"), "utf8"), "mine\n", "the rest kept");
  assert.match(r.out, /deleted 1 file[\s\S]*kept[\s\S]*leftovers\/a\/notes\.txt/);
});

test("W15 finish-run removes the leftovers folder when all of it is rebuildable", () => {
  const s = runReady();
  writeFileSync(join(s.integration, ".gitignore"), ".bfw/\ndist/\n");
  s.ok(["commit", "--message", "ignore dist"]);
  mkdirSync(join(s.integration, "dist"), { recursive: true });
  writeFileSync(join(s.integration, "dist", "old.js"), "built\n");
  writeFileSync(join(s.fakes, "a.sh"), `printf '.bfw/\\n' > .gitignore; mkdir -p a; echo ok > a/done.txt\n`);
  s.mode("a", "script");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), files: ["a/**", ".gitignore"] }] }));
  assert.equal(drive(s).code, 0);
  s.run(["finish-run"]);
  assert.ok(!existsSync(join(s.dir, "leftovers")));
});

test("W16 a task's brief reaches its worker and its reviewer", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), brief: "BRIEFMARK: change the loop in a/x, keep its output byte for byte." }, runTask("b")] }));
  assert.equal(drive(s).code, 0);
  assert.ok(callsLog(s).includes("BRIEFMARK"), "worker brief");
  assert.match(readFileSync(join(s.dir, "briefs", "a.md"), "utf8"), /## Your task\n\na\n\nBRIEFMARK: change the loop[^\n]*\n\nChange only these files/);
  assert.match(readFileSync(join(s.dir, "workers", "a.review0.prompt.md"), "utf8"), /BRIEFMARK/);
  assert.match(readFileSync(join(s.dir, "briefs", "b.md"), "utf8"), /## Your task\n\nb\n\nChange only these files/, "no brief, no gap");
  assert.doesNotMatch(readFileSync(join(s.dir, "briefs", "b.md"), "utf8"), /\{\{BRIEF\}\}/);
});

test("W17 revert takes a merged task's change out of the integration branch, and the board and summary say why", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b"), runTask("c", ["b"])] }));
  assert.equal(drive(s).code, 0);
  assert.match(s.run(["revert", "a"]).err, /needs --reason/);
  assert.match(s.run(["revert", "b", "--reason", "x"]).err, /c builds on b/);
  writeFileSync(join(s.integration, "scratch.txt"), "dirty\n");
  assert.match(s.run(["revert", "a", "--reason", "x"]).err, /uncommitted changes/);
  rmSync(join(s.integration, "scratch.txt"));
  const r = s.ok(["revert", "a", "--reason", "measured 4% slower on static"]);
  assert.match(r.out, /reverts a\. Run the gate/);
  assert.ok(!existsSync(join(s.integration, "a", "done.txt")), "a's change is gone");
  assert.ok(existsSync(join(s.integration, "b", "done.txt")), "b's stays");
  assert.match(sh(s.integration, "git", "log", "-1", "--format=%s%n%b"), /^bfw: revert a: a\nReverts [0-9a-f]{40}\.\n\nmeasured 4% slower on static/);
  assert.equal(s.task("a").reverted, "measured 4% slower on static");
  assert.match(s.run(["revert", "a", "--reason", "x"]).err, /reverted already/);
  s.ok(["finish-run", "--discard", "test"]);
  const summary = readFileSync(join(s.dir, "SUMMARY.md"), "utf8");
  assert.match(summary, /\*\*a\*\* \(local, merged, then reverted\): a\n  reverted: measured 4% slower on static/);
  assert.match(summary, /\*\*b\*\* \(local, merged\)/);
});

test("W17 revert refuses a merge whose revert conflicts with later work, and changes nothing", () => {
  const s = runReady();
  writeFileSync(join(s.fakes, "b.sh"), `mkdir -p a; echo changed > a/done.txt; mkdir -p b; echo ok > b/done.txt\n`);
  s.mode("b", "script");
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), { ...runTask("b", ["a"]), files: ["b/**", "a/done.txt"] }] }));
  assert.equal(drive(s).code, 0);
  s.ok(["revert", "b", "--reason", "first"]);
  writeFileSync(join(s.integration, "a", "done.txt"), "lead's edit\n");
  s.ok(["commit", "--message", "lead edits a"]);
  const head = sh(s.integration, "git", "rev-parse", "HEAD");
  assert.match(s.run(["revert", "a", "--reason", "x"]).err, /conflicts with later work[\s\S]*Nothing changed/);
  assert.equal(sh(s.integration, "git", "rev-parse", "HEAD"), head);
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  assert.equal(s.task("a").reverted, undefined);
});

test("W18 the integration worktree gets the Copy into worktrees files too, and finish-run still removes it", () => {
  const s = setUp();
  writeFileSync(join(s.repo, ".gitignore"), ".bfw/\ntoolchain.tar\n");
  writeFileSync(join(s.repo, "toolchain.tar"), "TOOLS\n");
  writeFileSync(join(s.repo, "BRUTE_FORCE_WALL.md"), "# x\n\n## Copy into worktrees\n\n- `toolchain.tar`: the compiler\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "project file");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  assert.equal(readFileSync(join(s.integration, "toolchain.tar"), "utf8"), "TOOLS\n");
  const r = s.ok(["finish-run", "--discard", "test"]);
  assert.ok(!existsSync(s.integration), r.out);
  assert.match(r.out, /audit: nothing left behind/);
});

test("W19 scratch makes a throwaway checkout of the base, remove deletes it, and finish-run deletes any left", () => {
  const s = setUp();
  writeFileSync(join(s.repo, ".gitignore"), ".bfw/\ntoolchain.tar\n");
  writeFileSync(join(s.repo, "toolchain.tar"), "TOOLS\n");
  writeFileSync(join(s.repo, "BRUTE_FORCE_WALL.md"), "# x\n\n## Copy into worktrees\n\n- `toolchain.tar`\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "project file");
  s.ok(["init", "--run", "r1", "--base", "main"], spec);
  writeFileSync(join(s.integration, "new.txt"), "on the run's branch\n");
  s.ok(["commit", "--message", "lead work"]);
  const base = join(s.dir, "scratch", "base");
  assert.match(s.ok(["scratch", "base"]).out, /scratch checkout of [0-9a-f]{12} at .*scratch\/base/);
  assert.ok(existsSync(join(base, "README")) && !existsSync(join(base, "new.txt")), "the base, not the run's branch");
  assert.equal(readFileSync(join(base, "toolchain.tar"), "utf8"), "TOOLS\n");
  assert.match(s.run(["scratch", "base"]).err, /exists/);
  assert.match(s.run(["scratch", "Bad Name"]).err, /use a-z/);
  s.ok(["scratch", "tip", "--at", "bfw/r1/main"]);
  assert.ok(existsSync(join(s.dir, "scratch", "tip", "new.txt")));
  mkdirSync(join(base, "out"));
  writeFileSync(join(base, "out", "build.bin"), "x");
  writeFileSync(join(base, "README"), "edited\n");
  s.ok(["scratch", "base", "remove"]);
  assert.ok(!existsSync(base));
  writeFileSync(join(s.dir, "scratch", "tip", "README"), "edited\n");
  const r = s.ok(["finish-run", "--discard", "test"]);
  assert.match(r.out, /scratch: deleted 1 checkout\(s\): tip/);
  assert.ok(!existsSync(join(s.dir, "scratch")));
  assert.doesNotMatch(sh(s.repo, "git", "worktree", "list"), /scratch/);
  assert.match(r.out, /audit: nothing left behind/);
});

test("W20 init runs install in the integration worktree; when it fails, init says so and exits 1, the run set up", () => {
  const s = setUp();
  const r = s.run(["init", "--run", "r1", "--base", "main"], runSpec({ install: `pwd > "$BFW_FAKE_DIR/where"; echo no lockfile; exit 4` }));
  assert.equal(r.code, 1);
  assert.match(r.err, /the run is set up, but install failed in the integration worktree[\s\S]*no lockfile[\s\S]*each merge runs install again/);
  assert.equal(readFileSync(join(s.fakes, "where"), "utf8").trim(), s.integration);
  assert.ok(existsSync(join(s.dir, "board.json")) && existsSync(s.integration));
  const ok = setUp();
  assert.match(ok.ok(["init", "--run", "r1", "--base", "main"], runSpec({ install: "true" })).out, /installed in the integration worktree \(true\)/);
});

test("W21 the spec's merge_check runs on every merge's result, and blocks the merge that breaks it though the task's own check passes", () => {
  const s = runReady({ merge_check: `echo run >> "$BFW_FAKE_DIR/merge-checks"; ! test -f b/breaks.txt` });
  writeFileSync(join(s.fakes, "b.sh"), "mkdir -p b; echo ok > b/done.txt; echo x > b/breaks.txt\n");
  s.mode("b", "script");
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b", ["a"])] }));
  const r = driveUntil(s, () => s.task("b").state === "blocked");
  assert.equal(r.code, 2, r.err + r.out);
  assert.equal(s.task("a").state, "merged");
  assert.equal(s.task("b").blocked_at, "merge");
  assert.match(s.task("b").reason, /merge_check failed on the merged result \(exit 1\)/);
  assert.ok(!existsSync(join(s.integration, "b")), "b didn't merge");
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  assert.equal(readFileSync(join(s.fakes, "merge-checks"), "utf8").trim().split("\n").length, 2);
});

test("W22 a rerun of an earlier task's check leaves out the plain commands it starts with that this merge's own check has just run, and nothing else", () => {
  const s = runReady();
  const log = (x: string) => `echo ${x} >> "$BFW_FAKE_DIR/ran"`;
  writeFileSync(join(s.fakes, "build"), `#!/bin/sh\necho build >> "$BFW_FAKE_DIR/ran"\n`);
  chmodSync(join(s.fakes, "build"), 0o755);
  const build = `${s.fakes}/build --quick`;
  writeFileSync(join(s.fakes, "c.sh"), "mkdir -p c; echo ok > c/done.txt; echo x > a/extra.txt; echo x > b/extra.txt\n");
  s.mode("c", "script");
  s.ok(["add"], JSON.stringify({ tasks: [
    { ...runTask("a"), done_check: `${build} && ${log("a")} && test -f a/done.txt` },
    { ...runTask("b", ["a"]), done_check: `cd b && ${log("b")} && test -f done.txt` },
    { ...runTask("c", ["b"]), files: ["c/**", "a/extra.txt", "b/extra.txt"], done_check: `${build} && ${log("c")} && test -f c/done.txt` },
  ] }));
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
  assert.deepEqual(readFileSync(join(s.fakes, "ran"), "utf8").trim().split("\n"), ["build", "a", "b", "build", "c", "a", "b"]);
});

test("W22 a shared cd stays in the rerun: the rest of the check depends on it", () => {
  const s = runReady();
  writeFileSync(join(s.fakes, "b.sh"), "echo ok > a/two.txt\n");
  s.mode("b", "script");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), done_check: "cd a && test -f done.txt" }, { ...runTask("b", ["a"]), files: ["a/two.txt"], done_check: "cd a && test -f two.txt" }] }));
  const r = drive(s);
  assert.equal(r.code, 0, r.err + r.out);
});

test("W23 rereview gives a task whose reviewer was cut off a fresh one on the same commit; it refuses any other blocked task", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  writeFileSync(join(s.fakes, "a.review"), "noreport,pass");
  s.mode("b", "blocked");
  driveUntil(s, () => s.task("a").state === "blocked" && s.task("b").state === "blocked");
  const sha = s.task("a").verified_sha;
  assert.equal(s.run(["rereview", "b"]).code, 1);
  assert.equal(s.task("b").state, "blocked");
  s.ok(["rereview", "a"]);
  assert.equal(s.task("a").state, "review");
  assert.equal(s.task("a").verified_sha, sha);
  drive(s);
  assert.equal(s.task("a").state, "merged");
  assert.equal(reviews(s).length, 2);
});

test("W24 remerge has run merge a task blocked at its merge again; it refuses one that isn't", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), done_check: `test -f "$BFW_FAKE_DIR/env-ok" && test -f a/done.txt` }, runTask("b")] }));
  s.mode("b", "blocked");
  driveUntil(s, () => s.task("a").state === "blocked" && s.task("b").state === "blocked");
  assert.match(s.run(["remerge", "b"]).err, /not at its merge/);
  writeFileSync(join(s.fakes, "env-ok"), "");
  s.ok(["remerge", "a"]);
  assert.equal(s.task("a").state, "blocked", "run does it, not remerge");
  drive(s);
  assert.equal(s.task("a").state, "merged");
  assert.deepEqual(openFor(s, "a"), []);
});

test("W25 a review prompt too long for one argument still reaches the reviewer, with the worker's latest report", () => {
  const s = runReady();
  writeFileSync(join(s.fakes, "a.sh"), `mkdir -p a; echo ok > a/done.txt; "$BFW_NODE" -e 'require("fs").writeFileSync("a/big.txt", "0123456789\\n".repeat(13000))'\n`);
  s.mode("a", "script");
  writeFileSync(join(s.fakes, "a.review"), "fix,pass");
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  const r = driveUntil(s, () => s.task("a").state === "merged");
  assert.equal(s.task("a").state, "merged", r.err + r.out);
  const first = readFileSync(join(s.dir, "workers", "a.review0.prompt.md"), "utf8");
  assert.ok(first.length > 131_072, String(first.length));
  assert.match(first, /## The worker's report\n\na done/);
  assert.doesNotMatch(first, /after a fix round/);
  assert.match(readFileSync(join(s.dir, "workers", "a.review1.prompt.md"), "utf8"), /Its latest one, after a fix round/);
});

test("W26 the driver leaves none of its own fetch refs behind", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runnerTask("a")] }));
  s.ok(["runners", "start", "--count", "1", "--approved", APPROVED]);
  s.ok(["start", "a"]);
  assert.equal(sh(s.repo, "git", "for-each-ref", "refs/bfw-fetched"), "");
});

// ---------- X: what a cloud run from a project's thread found ----------

const wall = (s: ReturnType<typeof setUp>, op: string, input: unknown) => {
  const r = spawnSync(process.execPath, [BOARD, op, "--dir", s.dir], { input: JSON.stringify(input), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};

// A cloud worker's next report on top of its last one, with a file of its own under it.
function reportAgain(s: ReturnType<typeof withOrigin>, id: string, status: string, file: string) {
  const clone = join(s.root, `cloud-${id}`);
  writeFileSync(join(clone, file), "ok\n");
  sh(clone, "git", "add", "-A");
  sh(clone, "git", "commit", "-qm", file);
  const sha = sh(clone, "git", "rev-parse", "HEAD");
  sh(clone, "git", "commit", "-q", "--allow-empty", "-m", "bfw-report", "-m", "```bfw-report\n" + JSON.stringify({ status, summary: `${file} ${status}`, verified_sha: sha, checks: [], left_running: [] }) + "\n```");
  sh(clone, "git", "push", "-q", "origin", `bfw/r1/${id}`);
  return sha;
}

function cloudBlocked(s: ReturnType<typeof withOrigin>) {
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  s.ok(["start", "c"]);
  s.ok(["attach", "c", "--session", "session_01abc"]);
  fakeCloud(s, "c");
  s.ok(["poll"]); // its first report
  reportAgain(s, "c", "blocked", "c/more.txt");
}

test("X1 with claude signed out, init says what works, and start, run and runners refuse before they claim anything", () => {
  const s = setUp();
  writeFileSync(join(s.fakes, "signed-out"), "");
  const i = s.ok(["init", "--run", "r1", "--base", "main"], spec);
  assert.match(i.out, /isn't signed in[^\n]*Cloud tasks work/);
  s.ok(["add"], tasks("a"));
  for (const cmd of [["start", "a"], ["run"]]) {
    const r = s.run(cmd);
    assert.equal(r.code, 1, cmd[0]);
    assert.match(r.err, /isn't signed in/, cmd[0]);
  }
  assert.equal(s.task("a").state, "todo");
  assert.equal(callsLog(s), "", "no worker or reviewer was tried");
});

test("X2 init takes its folder from --run when --dir is left out", () => {
  const s = setUp();
  const r = spawnSync(process.execPath, [DRIVER, "init", "--run", "r1", "--base", "main"], { cwd: s.repo, input: spec, encoding: "utf8", env: s.env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(s.board().run, "r1");
});

test("X3 signed out, a cloud task is started by hand at once, without the archive rule, its brief saying what the user approved", () => {
  const s = withOrigin({ launch: true });
  writeFileSync(join(s.fakes, "signed-out"), "");
  allowArchive(s.repo, { permissions: {} });
  sh(s.repo, "git", "push", "-q", "origin", "main");
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c"), cloudTask("d")] }));
  const r = s.ok(["start", "c", "--approved", "nine workers pushing bfw/r1/* branches"]);
  assert.match(r.out, /isn't signed in/);
  assert.match(r.out, /archive_session/, "the rule is a note");
  assert.equal(callsLog(s), "", "claude --cloud wasn't tried");
  assert.equal(s.task("c").state, "running");
  s.ok(["start", "d"]);
  for (const id of ["c", "d"]) {
    const brief = readFileSync(join(s.dir, "briefs", `${id}.md`), "utf8");
    assert.match(brief, /user approved[^\n]*nine workers pushing/, id);
    assert.doesNotMatch(brief, /\{\{/, id);
  }
});

test("X4 fix by hand records the round before the message is sent, and only a newer report ends it", () => {
  const s = withOrigin();
  cloudInReview(s);
  writeFileSync(join(s.fakes, "signed-out"), "");
  const r = s.ok(["fix", "c"], "the test for x is missing");
  assert.match(r.out, /session_01abc/);
  assert.match(readFileSync(join(s.dir, "briefs", "c.message.md"), "utf8"), /the test for x is missing/);
  assert.doesNotMatch(callsLog(s), /--cloud session_01abc/);
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "running");
  fakeFix(s, "c");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "review");
  assert.equal(s.task("c").rounds, 1);
});

test("X5 answer sends a blocked cloud task's session on with its wider file list, without spending its fix round", () => {
  const s = withOrigin();
  cloudBlocked(s);
  // read as blocked: the first report is still the last one read
  wall(s, "move", { id: "c", to: "blocked", reason: "needs: shared.txt" });
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "blocked");
  assert.match(s.task("c").reason, /more.txt blocked/, "a newer blocked report replaces the reason");
  s.ok(["edit", "c", "--files", "c/**,shared.{ts,{txt,md}}"]);
  assert.deepEqual(s.task("c").files, ["c/**", "shared.{ts,{txt,md}}"]);
  s.ok(["answer", "c", "--by-hand"], "yes, change shared.txt too");
  assert.match(readFileSync(join(s.dir, "briefs", "c.message.md"), "utf8"), /change only c\/\*\*, shared\.\{ts,\{txt,md\}\}[\s\S]*yes, change shared/);
  assert.equal(s.task("c").state, "running");
  assert.equal(s.task("c").worker, "session_01abc");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "running", "the blocked report is old news");
  const sha = reportAgain(s, "c", "done", "shared.txt");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "review");
  assert.equal(s.task("c").verified_sha, sha);
  assert.equal(s.task("c").rounds, 0);
  s.ok(["merge", "c"]);
  assert.ok(existsSync(join(s.integration, "shared.txt")));
});

test("X6 poll takes up a new report on a blocked cloud task nobody told the driver about; one the lead stopped stays stopped", () => {
  const s = withOrigin();
  cloudBlocked(s);
  wall(s, "move", { id: "c", to: "blocked", reason: "x" });
  s.ok(["poll"]);
  reportAgain(s, "c", "done", "c/last.txt");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "review");
  s.ok(["cost", "c=1"]);
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("d")] }));
  s.ok(["start", "d"]);
  s.ok(["attach", "d", "--session", "session_01d"]);
  s.ok(["stop", "d"]);
  fakeCloud(s, "d");
  s.ok(["poll"]);
  assert.equal(s.task("d").state, "blocked");
});

test("X7 a cloud task blocked at its merge merges again, also with newer work from its session", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c", { done_check: "test -f c/late.txt" })] }));
  s.ok(["start", "c"]);
  s.ok(["attach", "c", "--session", "session_01abc"]);
  fakeCloud(s, "c");
  s.ok(["poll"]);
  assert.equal(s.run(["merge", "c"]).code, 1);
  assert.equal(s.task("c").blocked_at, "merge");
  assert.match(s.run(["merge", "c"]).err, /done_check failed/, "tried again, not refused");
  reportAgain(s, "c", "done", "c/late.txt");
  s.ok(["poll"]);
  s.ok(["merge", "c"]);
  assert.ok(existsSync(join(s.integration, "c", "late.txt")));
});

test("X8 a cloud session's cost goes on the board as a total; the 80% stop counts it, and no cloud task starts while one is unread", () => {
  const s = withOrigin(); // a $5 budget
  cloudInReview(s);
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("d"), { ...cloudTask("e"), backend: "local" }] }));
  assert.match(s.run(["start", "d"]).err, /what c cost/);
  s.ok(["start", "e"]); // a local task's cost is always known
  s.ok(["cost", "c=1.5", "lead=7"]);
  s.ok(["cost", "c=$2.25"]);
  assert.equal(s.task("c").cost_usd, 2.25, "a total, not a sum");
  assert.equal(s.board().lead_usd, 7);
  s.ok(["start", "d"]);
  s.ok(["stop", "d"]);
  s.ok(["fix", "c"], "findings");
  fakeFix(s, "c");
  assert.match(s.ok(["poll"]).out, /driver cost c=/);
  assert.equal(s.task("c").cost_due, true, "it worked since");
  assert.match(s.ok(["cost", "c=4.10"]).out, /nothing new starts/);
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("f")] }));
  assert.match(s.run(["start", "f"]).err, /budget: \$4\.1/);
  for (const bad of [["cost"], ["cost", "c"], ["cost", "c=-1"], ["cost", "e=1"], ["cost", "nope=1"], ["cost", "c=1", "zz=2"]]) assert.equal(s.run(bad).code, 1, bad.join(" "));
  assert.equal(s.task("c").cost_usd, 4.1, "a bad list changes nothing");
  s.ok(["cost", "c=unknown"]);
  assert.match(wall(s, "status", {}), /c .*cost not known/);
});

test("X9 finish --archived and finish-run --archived let go of sessions the lead closed, so the audit can pass", () => {
  const s = withOrigin();
  cloudInReview(s);
  s.ok(["merge", "c"]);
  writeFileSync(join(s.fakes, "cloud"), "sendfail");
  const r = s.run(["finish", "c"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /finish c --archived/);
  s.ok(["finish", "c", "--archived"]);
  assert.ok(s.ledger().filter(x => x.kind === "cloud-session").every(x => x.state === "released"));
  assert.match(s.ok(["finish-run", "--archived", "--discard", "a test"]).out, /audit: nothing left behind/);
});

test("X10 review gives a cloud task's reviewer a checkout with the dependencies in, and the same prompt; merge and finish clear it", () => {
  const s = withOrigin();
  cloudInReview(s);
  const b = JSON.parse(readFileSync(join(s.dir, "board.json"), "utf8"));
  writeFileSync(join(s.dir, "board.json"), JSON.stringify({ ...b, install: "echo in > installed.txt" }));
  const at = join(s.dir, "scratch", "review-c");
  const r = s.ok(["review", "c"]);
  assert.ok(r.out.includes(at));
  assert.ok(existsSync(join(at, "c", "done.txt")) && existsSync(join(at, "installed.txt")));
  const prompt = readFileSync(join(s.dir, "workers", "c.review0.prompt.md"), "utf8");
  assert.match(prompt, /show it failing[\s\S]*\+\+\+ b\/c\/done\.txt[\s\S]*bfw-review/);
  writeFileSync(join(s.dir, "board.json"), JSON.stringify(b));
  s.ok(["merge", "c"]);
  s.ok(["finish", "c"]);
  assert.ok(!existsSync(at));
  assert.equal(s.run(["scratch", "review-x"]).code, 1, "the reviewers' names");
});

test("X11 a merge whose driver was killed is undone by the next one, its check stopped, and what the lead left there kept", async () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: [{ ...JSON.parse(tasks("a")).tasks[0], done_check: `test -f ${join(s.root, "go")} || { touch ${join(s.root, "checking")}; sleep 60; }` }] }));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  const p = spawn(process.execPath, [DRIVER, "merge", "a", "--dir", s.dir], { cwd: s.repo, env: s.env, stdio: "ignore" });
  const gone = new Promise(done => p.on("close", done));
  for (let i = 0; i < 200 && !existsSync(join(s.root, "checking")); i++) await new Promise(r => setTimeout(r, 50));
  assert.match(s.run(["merge", "a"]).err, /is running/, "not while it works");
  const check = Number(readFileSync(join(s.dir, "check.pid"), "utf8"));
  p.kill("SIGKILL");
  await gone;
  writeFileSync(join(s.integration, "README"), "hello\nmine\n");
  assert.match(s.run(["commit", "--message", "x"]).err, /cut off/, "half a merge is never committed");
  writeFileSync(join(s.root, "go"), "");
  const r = s.ok(["merge", "a"]);
  assert.match(r.out, /cut off/);
  assert.equal(s.task("a").state, "merged");
  assert.match(readFileSync(join(s.dir, "leftovers", "a", "cut-off.patch"), "utf8"), /\+mine/);
  assert.equal(readFileSync(join(s.integration, "README"), "utf8"), "hello\n");
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  if (PS) assert.doesNotMatch(spawnSync("ps", ["-o", "stat=", "-p", String(check)], { encoding: "utf8" }).stdout, /^[^Z\s]/, "its check doesn't run on");
});

test("X12 update brings the main branch in; a conflict waits for the lead's commit, or is aborted", () => {
  const s = initialised();
  assert.match(s.ok(["update"]).out, /already/);
  writeFileSync(join(s.repo, "news.txt"), "new\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "news");
  assert.match(s.ok(["update"]).out, /brought 1 commit of main[\s\S]*measure any baseline again/);
  assert.ok(existsSync(join(s.integration, "news.txt")));
  writeFileSync(join(s.integration, "README"), "ours\n");
  s.ok(["commit", "--message", "ours"]);
  writeFileSync(join(s.repo, "README"), "theirs\n");
  sh(s.repo, "git", "commit", "-qam", "theirs");
  assert.match(s.run(["update"]).err, /conflicts in README/);
  assert.match(s.run(["commit", "--message", "x"]).err, /conflict markers/);
  s.ok(["update", "--abort"]);
  assert.equal(readFileSync(join(s.integration, "README"), "utf8"), "ours\n");
  s.run(["update"]);
  writeFileSync(join(s.integration, "README"), "both\n");
  s.ok(["commit", "--message", "bring in main"]);
  assert.equal(spawnSync("git", ["merge-base", "--is-ancestor", "main", "bfw/r1/main"], { cwd: s.repo }).status, 0);
});

test("X13 split makes a branch per group from the main branch, with the tasks' changes and only the named commits of the lead's", async () => {
  const s = initialised();
  mkdirSync(join(s.integration, "tests", "acceptance"), { recursive: true });
  writeFileSync(join(s.integration, "tests", "acceptance", "x.txt"), "t\n");
  s.ok(["commit", "--message", "acceptance tests"]);
  s.ok(["add"], JSON.stringify({ tasks: [...JSON.parse(tasks("a", "b", "d")).tasks, { ...JSON.parse(tasks("e")).tasks[0], depends_on: ["a"] }] }));
  for (const id of ["a", "b", "d", "e"]) {
    s.ok(["start", id]);
    await settle(s, [id]);
    s.ok(["merge", id]);
  }
  s.ok(["revert", "d", "--reason", "no gain"]);
  writeFileSync(join(s.integration, "fix.txt"), "fix\n");
  s.ok(["commit", "--message", "a fix of mine"]);
  const mine = sh(s.integration, "git", "rev-parse", "--short", "HEAD");
  // main moved on, and the run took it in
  writeFileSync(join(s.repo, "news.txt"), "new\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "news");
  s.ok(["update"]);
  const groups = (g: unknown) => JSON.stringify({ groups: g });
  for (const bad of [[{ branch: "bfw/x", tasks: ["a"] }], [{ branch: "main", tasks: ["a"] }], [{ branch: "x", tasks: ["d"] }], [{ branch: "x", tasks: [] }], [{ branch: "x", tasks: ["a"] }, { branch: "y", tasks: ["a"] }], [{ branch: "x", commits: ["main"] }]]) assert.equal(s.run(["split"], groups(bad)).code, 1, JSON.stringify(bad));
  const r = s.ok(["split"], groups([{ branch: "topic/one", tasks: ["b", "a"], commits: [mine] }, { branch: "two", tasks: ["e"] }]));
  const files = (b: string) => sh(s.repo, "git", "diff", "--name-only", "main", b).split("\n");
  assert.deepEqual(files("topic/one"), ["a/done.txt", "b/done.txt", "fix.txt"]);
  assert.deepEqual(files("two"), ["e/done.txt"]);
  assert.equal(sh(s.repo, "git", "rev-list", "--count", "main..topic/one"), "3", "one commit a task");
  assert.match(r.out, /e depends on a, which is in topic\/one/);
  assert.match(r.out, /in no group: \w+ acceptance tests \(only the run's own/);
  assert.doesNotMatch(r.out, /in no group: \w+ bfw: /, "reverted work and main's own aren't asked about");
  s.ok(["finish-run", "--discard", "taken as topic branches"]);
  assert.match(readFileSync(join(s.dir, "SUMMARY.md"), "utf8"), /## Branches by topic\n\n- topic\/one: a, b/);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "two"], { cwd: s.repo }).status, 0, "they outlive the run");
});

test("X13 split leaves out a group that doesn't apply by itself, and still makes the others", async () => {
  const s = initialised();
  s.ok(["add"], JSON.stringify({ tasks: ["p", "q", "z"].map(id => ({ ...JSON.parse(tasks(id)).tasks[0], files: id === "z" ? ["z/**"] : ["README"], done_check: "true" })) }));
  s.mode("p", "readme");
  s.mode("q", "readme");
  for (const id of ["p", "q", "z"]) {
    s.ok(["start", id]);
    await settle(s, [id]);
    s.ok(["merge", id]);
  }
  const r = s.run(["split"], JSON.stringify({ groups: [{ branch: "q-only", tasks: ["q"] }, { branch: "z-only", tasks: ["z"] }] }));
  assert.equal(r.code, 1);
  assert.match(r.err, /q-only: not made: q doesn't apply[\s\S]*README/);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "q-only"], { cwd: s.repo }).status, 1);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "z-only"], { cwd: s.repo }).status, 0);
});

test("X14 a runner on a machine where claude is signed out stops with the reason instead of failing every task", () => {
  const s = withOrigin();
  writeFileSync(join(s.fakes, "signed-out"), "");
  assert.match(s.run(["runners", "start", "--count", "1", "--approved", APPROVED]).err, /isn't signed in/);
  const r = spawnSync(process.execPath, [RUNNER, "--run", "r1", "--name", "r1", "--for", "1"], { cwd: s.repo, encoding: "utf8", env: s.env, timeout: 60_000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /isn't signed in/);
});

test("X15 a cloud task the lead stopped in its fix round stays stopped when its session still reports", () => {
  const s = withOrigin();
  cloudInReview(s);
  s.ok(["fix", "c", "--by-hand"], "findings");
  s.ok(["stop", "c"]);
  fakeFix(s, "c");
  s.ok(["poll"]);
  assert.equal(s.task("c").state, "blocked");
});

test("X16 a merge killed between its commit and the board's move is taken as done, and gate undoes half a merge first", async () => {
  const s = initialised();
  s.ok(["add"], tasks("a"));
  s.ok(["start", "a"]);
  await settle(s, ["a"]);
  const file = join(s.dir, "board.json");
  const board = readFileSync(file, "utf8");
  const head = s.task("a").verified_sha;
  const before = sh(s.integration, "git", "rev-parse", "HEAD");
  // a pid no process has: past the highest Linux and macOS give out
  const cut = () => writeFileSync(join(s.dir, "merging.json"), JSON.stringify({ task: "a", head, before, pid: 2 ** 22 + 1 }));
  sh(s.integration, "git", "merge", "-q", "--no-ff", "--no-commit", head);
  cut();
  assert.match(s.ok(["gate"]).out, /as it was before it/);
  assert.ok(!existsSync(join(s.integration, "a")));
  s.ok(["merge", "a"]);
  writeFileSync(file, board);
  cut();
  assert.match(s.ok(["merge", "a"]).out, /just after its commit, which stays/);
  assert.equal(s.task("a").state, "merged");
});

test("X17 a reviewer whose checkout is gone doesn't stop the next review, and one that hit its budget can be run again", () => {
  const s = initialised();
  s.ok(["add"], tasks("a", "b"));
  writeFileSync(join(s.fakes, "a.review"), "away,pass");
  writeFileSync(join(s.fakes, "b.review"), "overbudget,pass");
  const r = s.run(["run"]);
  assert.equal(s.task("a").state, "merged", r.err);
  assert.equal(s.task("a").rounds, 1);
  assert.match(s.task("b").reason, /without a verdict \(it reached its \$2 limit\)/);
  assert.equal(s.task("b").review_usd, 2.01);
  s.ok(["rereview", "b"]);
  s.ok(["run"]);
  assert.equal(s.task("b").state, "merged");
});

test("X18 finish-run where origin refuses deletes ends clean, with the command for the owner; run again after it, nothing is left", () => {
  const s = withOrigin();
  cloudInReview(s);
  s.ok(["merge", "c"]);
  sh(s.origin, "git", "config", "receive.denyDeletes", "true");
  const r = s.ok(["finish-run", "--archived", "--discard", "a test"]);
  assert.match(r.out, /left on purpose: 2 branches[\s\S]*:refs\/heads\/bfw\/r1\/[\s\S]*audit: nothing left behind/);
  sh(s.origin, "git", "config", "receive.denyDeletes", "false");
  sh(s.repo, "sh", "-c", r.out.split("\n").find(l => l.startsWith("  git push "))!);
  assert.equal(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/*"), "");
});

// ---------- a focus, sync, compare and offer ----------

const FOCUS = { focus: "Make real pages faster. Rank by what a person would notice.", stop: "a search finds nothing worth fixing, or the budget is spent" };

test("O1 a run's focus and when it stops reach every worker's brief, the status and the summary", () => {
  const s = runReady({ ...FOCUS, done: [] });
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  assert.equal(drive(s).code, 0);
  const brief = readFileSync(join(s.dir, "briefs", "a.md"), "utf8");
  assert.match(brief, /which decides what is worth doing: Make real pages faster\. Rank by what a person would notice\.\n\nThe run is done when:\n- a search finds nothing worth fixing, or the budget is spent\n/);
  assert.match(readFileSync(join(s.dir, "workers", "a.review0.prompt.md"), "utf8"), /Make real pages faster/);
  s.ok(["finish-run", "--discard", "test"]);
  assert.match(readFileSync(join(s.dir, "SUMMARY.md"), "utf8"), /Focus: Make real pages faster[^\n]*\n\nStops: a search finds nothing/);
  const plain = runReady();
  plain.ok(["add"], JSON.stringify({ tasks: [runTask("a")] }));
  drive(plain);
  assert.doesNotMatch(readFileSync(join(plain.dir, "briefs", "a.md"), "utf8"), /\{\{FOCUS\}\}|decides what is worth doing/);
});

test("O2 run --wake returns when the named task merges while another still works, and the next run carries on", () => {
  const s = runReady();
  s.mode("b", "sleep");
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  assert.match(s.run(["run", "--wake", "nope"]).err, /nope/);
  const r = s.run(["run", "--wake", "a"], "", { BFW_RUN_POLL_MS: "100" });
  assert.equal(r.code, 2, r.err + r.out);
  assert.match(r.out, /you asked to be woken[^\n]*\n  a: merged/);
  assert.equal(s.task("b").state, "running");
  assert.match(s.run(["run", "--wake", "a"]).err, /merged already/);
  s.ok(["add"], JSON.stringify({ tasks: [runTask("fix-from-a", ["a"])] }));
  assert.equal(s.run(["run", "--wake", "fix-from-a"], "", { BFW_RUN_POLL_MS: "100" }).code, 2);
  assert.equal(s.task("fix-from-a").state, "merged");
  s.ok(["stop", "b"]);
});

// the main branch moves on: a commit in the user's checkout
function mainMoves(s: ReturnType<typeof setUp>, file: string, text: string): string {
  mkdirSync(join(s.repo, file, ".."), { recursive: true });
  writeFileSync(join(s.repo, file), text);
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", `main: ${file}`);
  return sh(s.repo, "git", "rev-parse", "HEAD");
}

test("O3 sync brings the newest main branch in after every merged task's check and merge_check pass, and scratch then measures against it", () => {
  const s = runReady({ merge_check: `echo run >> "$BFW_FAKE_DIR/merge-checks"` });
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  assert.equal(drive(s).code, 0);
  assert.match(s.ok(["sync"]).out, /already holds main/);
  const sha = mainMoves(s, "news.txt", "new\n");
  const before = readFileSync(join(s.fakes, "merge-checks"), "utf8").length;
  assert.match(s.ok(["sync"]).out, /now holds main \([0-9a-f]{12}\), and every merged task's check passes/);
  assert.ok(readFileSync(join(s.fakes, "merge-checks"), "utf8").length > before);
  assert.ok(existsSync(join(s.integration, "news.txt")) && existsSync(join(s.integration, "a", "done.txt")));
  assert.equal(sh(s.integration, "git", "merge-base", "HEAD", "main"), sha);
  assert.equal(s.board().synced, sha);
  assert.ok(!existsSync(join(s.dir, "run.pid")), "its claim is gone");
  s.ok(["scratch", "base"]);
  assert.ok(existsSync(join(s.dir, "scratch", "base", "news.txt")));
});

test("O4 a sync that breaks merged work changes nothing and names every check that fails; sync resolve leaves it to fix, and continue checks it again", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: ["a", "b", "c"].map(id => ({ ...runTask(id), done_check: `test -f ${id}/done.txt && ! grep -q ${id} breaks` })) }));
  // grep fails on a missing file, so the checks pass until main brings one naming the task
  assert.equal(drive(s).code, 0);
  const head = sh(s.integration, "git", "rev-parse", "HEAD");
  mainMoves(s, "breaks", "a\nc\n");
  const r = s.run(["sync"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /a's done_check fails[\s\S]*c's done_check fails[\s\S]*Nothing changed/);
  assert.doesNotMatch(r.err, /b's done_check/);
  assert.equal(sh(s.integration, "git", "rev-parse", "HEAD"), head);
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  assert.equal(s.run(["sync", "resolve"]).code, 1);
  assert.match(s.run(["run"]).err, /a sync waits/);
  assert.match(s.run(["commit", "--message", "x"]).err, /a sync waits/);
  assert.match(s.run(["finish-run"]).err, /a sync waits/);
  assert.match(s.run(["sync"]).err, /waits in the integration worktree already/);
  assert.match(s.run(["sync", "continue"]).err, /a's done_check fails[\s\S]*still waits/);
  writeFileSync(join(s.integration, "breaks"), "nothing\n");
  s.ok(["sync", "continue"]);
  assert.equal(sh(s.integration, "git", "log", "-1", "--format=%P").split(" ").length, 2, "a merge of main");
  assert.equal(readFileSync(join(s.integration, "breaks"), "utf8"), "nothing\n");
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  assert.match(s.run(["sync", "continue"]).err, /no sync waits/);
});

test("O5 a sync that conflicts names the files; continue refuses conflict markers, and abort puts everything back", () => {
  const s = runReady();
  s.mode("a", "readme");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), files: ["README"], done_check: "grep -q a README" }] }));
  assert.equal(drive(s).code, 0);
  const head = sh(s.integration, "git", "rev-parse", "HEAD");
  mainMoves(s, "README", "main's own a\n");
  assert.match(s.run(["sync"]).err, /conflicts with the run's work in README/);
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  s.run(["sync", "resolve"]);
  assert.match(s.run(["sync", "continue"]).err, /README still has conflict markers/);
  s.ok(["sync", "abort"]);
  assert.equal(sh(s.integration, "git", "rev-parse", "HEAD"), head);
  assert.equal(sh(s.integration, "git", "status", "--porcelain"), "");
  assert.equal(readFileSync(join(s.integration, "README"), "utf8"), "from a\n");
  s.run(["sync", "resolve"]);
  writeFileSync(join(s.integration, "README"), "both a\n");
  s.ok(["sync", "continue"]);
  assert.equal(readFileSync(join(s.integration, "README"), "utf8"), "both a\n");
});

test("O6 while run works, sync is run's to do; one that fails brings run back to the lead", async () => {
  const s = runReady();
  s.mode("b", "sleep");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), done_check: "test -f a/done.txt && ! grep -q a breaks" }, runTask("b")] }));
  const child = spawn(process.execPath, [DRIVER, "run", "--dir", s.dir], { cwd: s.repo, env: { ...s.env, BFW_RUN_POLL_MS: "100" }, stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  child.stdout.on("data", d => (said += d));
  child.stderr.on("data", d => (said += d));
  const ended = new Promise<number | null>(r => child.on("exit", r));
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 300 && !ok(); i++) await new Promise(r => setTimeout(r, 100));
    assert.ok(ok(), said);
  };
  await until(() => s.board().tasks[0].state === "merged");
  mainMoves(s, "news.txt", "new\n");
  assert.match(s.ok(["sync"]).out, /run is working/);
  assert.match(s.run(["sync", "resolve"]).err, /already running/);
  await until(() => existsSync(join(s.integration, "news.txt")) && s.board().synced !== undefined);
  mainMoves(s, "breaks", "a\n");
  s.ok(["sync"]);
  assert.equal(await ended, 2, said);
  assert.match(said, /a's done_check fails[\s\S]*needs the lead: the sync/);
  assert.equal(s.task("b").state, "running", "the worker goes on");
  s.ok(["stop", "b"]);
});

test("O7 compare runs a command on two builds by turns, says whether the difference is real, and leaves no checkout", () => {
  const s = initialised();
  writeFileSync(join(s.integration, "size.txt"), "80\n");
  s.ok(["commit", "--message", "smaller"]);
  const measure = `printf '%s ' "$(cat built)" >> "$BFW_FAKE_DIR/turns"; n=$(cat size.txt 2>/dev/null || echo 100); echo "size: $n"`;
  const r = s.ok(["compare", "--command", measure, "--build", "(cat size.txt 2>/dev/null || echo base) > built", "--read", "number", "--pairs", "6"]);
  assert.match(r.out, /a: [0-9a-f]{40} \([0-9a-f]{12}\): 100\nb: bfw\/r1\/main \([0-9a-f]{12}\): 80\n/);
  assert.match(r.out, /real: b is better, 20\.0% less than a \(95% range: 20\.0% less to 20\.0% less\)/);
  assert.equal(readFileSync(join(s.fakes, "turns"), "utf8").trim(), "base 80 base 80 80 base base 80 80 base base 80 80 base", "one of each uncounted, then who goes first alternates");
  assert.ok(!existsSync(join(s.dir, "scratch")) || sh(s.dir, "ls", "scratch") === "");
  assert.equal(JSON.parse(readFileSync(join(s.dir, "measures.jsonl"), "utf8")).a.values.length, 6);
  assert.match(s.ok(["compare", "--command", "cat size.txt || echo 100", "--read", "number", "--better", "more", "--pairs", "6"]).out, /real: b is worse/);
  assert.match(s.ok(["compare", "--command", "echo 5", "--read", "number", "--pairs", "6"]).out, /noise: no difference shown/);
});

test("O7 compare uses a scratch checkout as it stands, times by default, and refuses what it can't judge", () => {
  const s = initialised();
  s.ok(["scratch", "slow"]);
  writeFileSync(join(s.dir, "scratch", "slow", "wait"), "0.15\n");
  const r = s.ok(["compare", "--a", "slow", "--b", "main", "--command", "sleep $(cat wait 2>/dev/null || echo 0.01)", "--pairs", "6"]);
  assert.match(r.out, /a: scratch checkout slow [^\n]* ms\n[\s\S]*real: b is better/);
  assert.ok(existsSync(join(s.dir, "scratch", "slow", "wait")), "the lead's own checkout stays");
  assert.match(s.run(["compare", "--command", "true", "--pairs", "5"]).err, /from 6/);
  assert.match(s.run(["compare", "--command", "echo none", "--read", "number"]).err, /no number/);
  assert.match(s.run(["compare", "--command", "echo why; exit 3"]).err, /exit 3\): why/);
  assert.match(s.run(["compare", "--command", "true", "--build", "echo broken; false"]).err, /building [\s\S]*broken/);
  assert.equal(sh(s.dir, "ls", "scratch"), "slow");
});

test("O8 offer makes a branch of only the tasks picked, on the newest main branch, once their checks pass there", () => {
  const s = runReady();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b"), runTask("c", ["b"]), runTask("d")] }));
  s.mode("d", "blocked");
  driveUntil(s, () => s.task("c").state === "merged" && s.task("a").state === "merged" && s.task("d").state === "blocked");
  mainMoves(s, "news.txt", "new\n");
  assert.match(s.run(["offer", "first", "c"]).err, /c builds on b: offer them together/);
  assert.match(s.run(["offer", "first", "d"]).err, /d is blocked/);
  assert.match(s.run(["offer", "first", "a", "b"]).err, /as one list/);
  const r = s.ok(["offer", "first", "a"]);
  assert.match(r.out, /bfw\/r1\/offer-first at [0-9a-f]{12}: a on main, 1 commit, checks passed/);
  assert.deepEqual(sh(s.repo, "git", "diff", "--name-only", "main", "bfw/r1/offer-first").split("\n"), ["a/done.txt"]);
  assert.equal(sh(s.repo, "git", "log", "-1", "--format=%s|%b", "bfw/r1/offer-first"), "a|a done");
  assert.equal(s.task("a").offered, "bfw/r1/offer-first");
  assert.match(s.run(["offer", "first", "a"]).err, /exists: pick another name/);
  // the user takes it, the run syncs, and what builds on b goes out next
  sh(s.repo, "git", "merge", "-q", "--no-ff", "--no-edit", "bfw/r1/offer-first");
  assert.match(s.ok(["sync"]).out, /now holds main/);
  assert.match(s.ok(["offer", "second", "b,c"]).out, /b, c on main, 2 commits/);
  assert.equal(sh(s.repo, "git", "log", "--format=%s", "main..bfw/r1/offer-second"), "c\nb");
  s.run(["finish", "d"]);
  const f = s.run(["finish-run", "--discard", "test"]);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/offer-first"], { cwd: s.repo }).status, 1, "merged, so cleaned up");
  assert.match(f.out, /left: [^\n]*offer-second[^\n]*unmerged/, "not taken yet: the audit names it");
});

test("O9 an offer that needs more than it holds makes no branch and says what is missing; --with adds the lead's own commit", () => {
  const s = runReady();
  mkdirSync(join(s.integration, "tests"), { recursive: true });
  writeFileSync(join(s.integration, "tests", "a.sh"), "test -f a/done.txt\n");
  s.ok(["commit", "--message", "a's acceptance test"]);
  const own = sh(s.integration, "git", "rev-parse", "HEAD");
  writeFileSync(join(s.fakes, "b.sh"), "echo more >> a/done.txt\n");
  s.mode("b", "script");
  s.ok(["add"], JSON.stringify({ tasks: [{ ...runTask("a"), done_check: "sh tests/a.sh" }, { ...runTask("b"), files: ["a/done.txt", "b/**"], done_check: "grep -q more a/done.txt" }] }));
  assert.equal(drive(s).code, 0);
  const r = s.run(["offer", "x", "a"]);
  assert.match(r.err, /a's done_check fails on main with only these tasks[\s\S]*No branch was made[\s\S]*--with/);
  assert.match(s.run(["offer", "x", "b"]).err, /b doesn't apply to main on its own: a conflict in a\/done\.txt\. a also changed that/);
  assert.equal(sh(s.repo, "git", "branch", "--list", "bfw/r1/offer-*"), "");
  assert.match(s.run(["offer", "x", "a", "--with", "main"]).err + s.run(["offer", "x", "a", "--with", "bfw/r1/main"]).err, /is a merge/);
  assert.match(s.ok(["offer", "x", "a", "--with", own]).out, /2 commits, checks passed/);
  assert.equal(sh(s.repo, "git", "log", "--format=%s", "main..bfw/r1/offer-x"), "a\na's acceptance test");
  assert.equal(sh(s.dir, "ls", "scratch"), "");
});

test("O10 offer never pushes; finish-run deletes a pushed offer on origin once merged, and names one that isn't", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [runTask("a"), runTask("b")] }));
  assert.equal(drive(s).code, 0);
  assert.match(s.ok(["offer", "x", "a"]).out, /a on origin\/main[\s\S]*only here/);
  s.ok(["offer", "y", "b"]);
  assert.ok(!remoteHas(s, "bfw/r1/offer-x"));
  // the user pushes both, and takes x
  sh(s.repo, "git", "push", "-q", "origin", "bfw/r1/offer-x", "bfw/r1/offer-y");
  sh(s.repo, "git", "merge", "-q", "--no-ff", "--no-edit", "bfw/r1/offer-x");
  sh(s.repo, "git", "push", "-q", "origin", "main");
  assert.match(s.ok(["sync"]).out, /now holds origin\/main/);
  const r = s.run(["finish-run", "--discard", "test"]);
  assert.equal(r.code, 1);
  assert.ok(!remoteHas(s, "bfw/r1/offer-x"), r.out);
  assert.ok(remoteHas(s, "bfw/r1/offer-y"), "not merged: it stays");
  assert.match(r.out, /left: [^\n]*remote[^\n]*offer-y[^\n]*unmerged/);
});
