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
  printf '\\033[1mCreated cloud session: Bfw test\\033[0m\\r\\nView: https://claude.ai/code/session_01fake%s?from=cli&m=0\\r\\nResume with: claude --teleport session_01fake%s\\r\\n' "$$" "$$"
  exit 0
fi
echo "memory=$CLAUDE_CODE_DISABLE_AUTO_MEMORY claudecode=$CLAUDECODE" >> "$BFW_FAKE_DIR/env.log"
[ "$1" = purge ] && exit 0
mode=$(cat "$BFW_FAKE_DIR/$BFW_TASK" 2>/dev/null || echo done)
echo "{\\"type\\":\\"system\\",\\"subtype\\":\\"init\\",\\"session_id\\":\\"sess-$BFW_TASK\\"}"
[ "$mode" = slow ] && sleep 1 && mode=done
[ "$mode" = sleep ] && sleep 30 && mode=done
[ "$mode" = noreport ] && exit 1
if [ "$mode" = child ]; then sleep 60 & echo $! > "$BFW_FAKE_DIR/child.pid"; sleep 30; exit 0; fi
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
  const env: NodeJS.ProcessEnv = { ...process.env, BFW_NODE: process.execPath, BFW_CLAUDE: claude, BFW_FAKE_DIR: fakes, BFW_GRACE_MS: "300", BFW_CLAUDE_TMP: join(root, "ctmp") };
  const run = (args: string[], input = "", extra: NodeJS.ProcessEnv = {}): Run => {
    const r = spawnSync(process.execPath, [DRIVER, ...args, "--dir", dir], { cwd: repo, input, encoding: "utf8", env: { ...env, ...extra } });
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
  assert.match(readFileSync(join(s.fakes, "calls.log"), "utf8"), /the test is missing/);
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

test("D8 C8 the driver pushes in one place only, never calls gh, forces, or resets", () => {
  const src = readFileSync(DRIVER, "utf8");
  for (const bad of [/"gh"/, /--force/, /"-f"/, /"\+/, /"-D"/, /"--hard"/, /reset/]) assert.doesNotMatch(src, bad);
  assert.equal(src.match(/"push"/g)?.length, 1, "one push, in pushIntegration");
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
  const call = readFileSync(join(s.fakes, "calls.log"), "utf8");
  assert.match(call, /^--cloud /m);
  assert.match(call, /origin\/bfw\/r1\/main/, "the prompt is the brief");
  assert.match(call, /--name bfw r1: c/);
  assert.equal(s.run(["attach", "c", "--session", "session_other"]).code, 1, "an attached task can't be attached again");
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

test("C10 BFW_CLOUD_LAUNCH=manual skips the launch", () => {
  const s = withOrigin();
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const started = s.ok(["start", "c"]);
  assert.match(started.out, /attach c --session/);
  assert.ok(!existsSync(join(s.fakes, "calls.log")) || !/--cloud/.test(readFileSync(join(s.fakes, "calls.log"), "utf8")));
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
  assert.match(readFileSync(join(s.fakes, "calls.log"), "utf8"), /^-p .*archive_session.* --cloud session_01abc$/m, "and asks its session to archive itself");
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
  assert.match(readFileSync(join(s.fakes, "calls.log"), "utf8"), /^-p [\s\S]*the test for x is missing[\s\S]* --cloud session_01abc$/m);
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
  const sent = readFileSync(join(s.fakes, "calls.log"), "utf8").split("\n").filter(l => / --cloud session_01abc$/.test(l));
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
    const s = withOrigin();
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
  const s = withOrigin();
  sh(s.repo, "git", "checkout", "-q", "-b", "lead");
  allowArchive(s.repo, { permissions: { allow: [] } });
  sh(s.repo, "git", "push", "-q", "origin", "lead");
  s.ok(["add"], JSON.stringify({ tasks: [cloudTask("c")] }));
  const r = s.run(["start", "c"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /origin\/lead/);
});

test("C20 start refuses when origin's default branch can't be found, whatever the lead's branch allows", () => {
  const s = withOrigin();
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
