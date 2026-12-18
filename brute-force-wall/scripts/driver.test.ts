// The local driver, against temp git repos and a fake `claude`:
// `node --test "brute-force-wall/scripts/*.test.ts"`, from the repo root.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const DRIVER = new URL("./driver.ts", import.meta.url).pathname;
const BOARD = new URL("./board.ts", import.meta.url).pathname;
const LEDGER = new URL("./ledger.ts", import.meta.url).pathname;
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
const FAKE = `#!/bin/sh
printf '%s\\n' "$*" >> "$BFW_FAKE_DIR/calls.log"
echo "memory=$CLAUDE_CODE_DISABLE_AUTO_MEMORY claudecode=$CLAUDECODE" >> "$BFW_FAKE_DIR/env.log"
[ "$1" = purge ] && exit 0
mode=$(cat "$BFW_FAKE_DIR/$BFW_TASK" 2>/dev/null || echo done)
echo "{\\"type\\":\\"system\\",\\"subtype\\":\\"init\\",\\"session_id\\":\\"sess-$BFW_TASK\\"}"
[ "$mode" = slow ] && sleep 1 && mode=done
[ "$mode" = sleep ] && sleep 30 && mode=done
[ "$mode" = noreport ] && exit 1
if [ "$mode" = child ]; then sleep 60 & echo $! > "$BFW_FAKE_DIR/child.pid"; sleep 30; exit 0; fi
if [ "$mode" = nocommit ]; then :; elif [ "$mode" = readme ]; then echo "from $BFW_TASK" > README; else mkdir -p "$BFW_TASK" && echo ok > "$BFW_TASK/done.txt"; fi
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
  const env = { ...process.env, BFW_NODE: process.execPath, BFW_CLAUDE: claude, BFW_FAKE_DIR: fakes, BFW_GRACE_MS: "300", BFW_CLAUDE_TMP: join(root, "ctmp") };
  const run = (args: string[], input = ""): Run => {
    const r = spawnSync(process.execPath, [DRIVER, ...args, "--dir", dir], { cwd: repo, input, encoding: "utf8", env });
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
  const calls = readFileSync(join(s.fakes, "calls.log"), "utf8");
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
  const launched = readFileSync(join(s.fakes, "calls.log"), "utf8").split("\n").filter(l => l.startsWith("-p ")).length;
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
  const calls = readFileSync(join(s.fakes, "calls.log"), "utf8");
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

test("D8 the driver never pushes, calls gh, forces, or resets", () => {
  const src = readFileSync(DRIVER, "utf8");
  for (const bad of [/"push"/, /"gh"/, /--force/, /"-D"/, /"--hard"/, /reset/]) assert.doesNotMatch(src, bad);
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
