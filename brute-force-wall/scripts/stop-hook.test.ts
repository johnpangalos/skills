// Tests the setup skill's Stop hook template against a throwaway repo:
// `node --test "brute-force-wall/scripts/*.test.ts"`, from the repo root.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const HOOK = new URL("../skills/setup/templates/stop-hook.sh", import.meta.url).pathname;
const roots: string[] = [];
after(() => roots.forEach(r => rmSync(r, { recursive: true, force: true })));

function repo(check: string | undefined) {
  const root = mkdtempSync(join(tmpdir(), "bfw-hook-"));
  roots.push(root);
  const project = join(root, "project");
  const tmp = join(root, "tmp");
  mkdirSync(join(project, "scripts"), { recursive: true });
  mkdirSync(tmp);
  const git = (...a: string[]) => spawnSync("git", a, { cwd: project, encoding: "utf8" });
  git("init", "-q");
  git("config", "user.email", "t@example.invalid");
  git("config", "user.name", "t");
  if (check !== undefined) {
    writeFileSync(join(project, "scripts", "check.sh"), check);
    chmodSync(join(project, "scripts", "check.sh"), 0o755);
  }
  writeFileSync(join(project, "README"), "x\n");
  git("add", "-A");
  git("commit", "-qm", "init");
  const run = (stdin: string, extra: NodeJS.ProcessEnv = {}) => {
    const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_PROJECT_DIR: project, TMPDIR: tmp };
    delete env.BFW_TASK;
    delete env.BFW_DONE_CHECK;
    const r = spawnSync("sh", [HOOK], { cwd: project, input: stdin, encoding: "utf8", env: { ...env, ...extra } });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const status = () => git("status", "--porcelain").stdout;
  const branch = (name: string) => git("checkout", "-q", "-b", name);
  return { project, tmp, run, status, branch };
}

const input = (session: string) => JSON.stringify({ session_id: session, hook_event_name: "Stop", stop_hook_active: false });
const PASS = "#!/bin/sh\necho all good\n";
const FAIL = "#!/bin/sh\necho 'test_total FAILED: expected 3, got 4'\nexit 1\n";

test("H1 a passing check lets Claude stop", () => {
  const r = repo(PASS).run(input("s1"));
  assert.equal(r.code, 0, r.err);
});

test("H2 a failing check sends Claude back with the output on stderr", () => {
  const r = repo(FAIL).run(input("s1"));
  assert.equal(r.code, 2);
  assert.match(r.err, /expected 3, got 4/);
});

test("H3 gives up after 3 failed tries per session; a pass resets the count", () => {
  const t = repo(FAIL);
  for (let i = 1; i <= 3; i++) assert.equal(t.run(input("s1")).code, 2, `try ${i}`);
  const fourth = t.run(input("s1"));
  assert.equal(fourth.code, 0);
  assert.match(fourth.err, /giving up/i);
  assert.equal(t.run(input("s2")).code, 2, "another session starts at 0");
  writeFileSync(join(t.project, "scripts", "check.sh"), PASS);
  assert.equal(t.run(input("s2")).code, 0);
  writeFileSync(join(t.project, "scripts", "check.sh"), FAIL);
  assert.equal(t.run(input("s2")).code, 2, "count was reset by the pass");
});

test("H3 a session id too long for a file name still gives up after 3 tries", () => {
  const t = repo(FAIL);
  const long = "a".repeat(300);
  for (let i = 1; i <= 3; i++) assert.equal(t.run(input(long)).code, 2, `try ${i}`);
  assert.equal(t.run(input(long)).code, 0);
});

test("H3 a counter that can't be written lets Claude stop rather than loop", () => {
  const t = repo(FAIL);
  rmSync(t.tmp, { recursive: true });
  writeFileSync(t.tmp, "not a folder");
  const r = t.run(input("s1"));
  assert.equal(r.code, 0);
  assert.match(r.err, /can't keep count/);
});

test("H4 the counter lives outside the repo and git status is unchanged", () => {
  const t = repo(FAIL);
  t.run(input("s1"));
  assert.equal(t.status(), "");
  assert.notEqual(readdirSync(t.tmp).length, 0);
});

test("H5 no check script: Claude may stop, with a note", () => {
  const r = repo(undefined).run(input("s1"));
  assert.equal(r.code, 0);
  assert.match(r.err, /check\.sh/);
});

test("H6 hostile session ids and input still give a safe counter path", () => {
  for (const stdin of [input("../../etc/x"), input("a/b"), "", "not json", JSON.stringify({ session_id: "" })]) {
    const t = repo(FAIL);
    const r = t.run(stdin);
    assert.equal(r.code, 2, `stdin ${JSON.stringify(stdin)}: ${r.err}`);
    assert.equal(t.status(), "");
    for (const f of readdirSync(t.tmp)) assert.doesNotMatch(f, /[/]|\.\./);
  }
});

// A worker's done check: the driver passes it in. check.sh would run every task's acceptance
// tests, and other tasks' pass only once those tasks merge.
const worker = (check: string) => ({ BFW_TASK: "a", BFW_DONE_CHECK: check });

test("H7 in a worker the hook runs the task's done check, not check.sh", () => {
  const t = repo(FAIL);
  const pass = t.run(input("s1"), worker("test -f README && echo 'it''s \"fine\"'"));
  assert.equal(pass.code, 0, pass.err);
  const fail = t.run(input("s1"), worker("echo 'want done.txt' && test -f done.txt"));
  assert.equal(fail.code, 2);
  assert.match(fail.err, /done check/);
  assert.match(fail.err, /want done\.txt/);
  assert.doesNotMatch(fail.err, /expected 3, got 4/, "check.sh didn't run");
});

test("H7 a worker's failing done check gives up after 3 tries, like check.sh", () => {
  const t = repo(PASS);
  for (let i = 1; i <= 3; i++) assert.equal(t.run(input("s1"), worker("false")).code, 2, `try ${i}`);
  const fourth = t.run(input("s1"), worker("false"));
  assert.equal(fourth.code, 0);
  assert.match(fourth.err, /giving up/i);
  assert.equal(t.status(), "");
});

test("H7 the done check runs from the worktree root, wherever the hook starts", () => {
  const t = repo(PASS);
  mkdirSync(join(t.project, "sub"));
  const r = spawnSync("sh", [HOOK], { cwd: join(t.project, "sub"), input: input("s1"), encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: t.project, TMPDIR: t.tmp, ...worker("test -f README") } });
  assert.equal(r.status, 0, r.stderr);
});

test("H8 a worker with no done check passed in (a cloud worker) isn't held by check.sh", () => {
  const t = repo(FAIL);
  for (const env of [{ BFW_TASK: "a" }, { BFW_TASK: "a", BFW_DONE_CHECK: "" }, { BFW_TASK: "a", BFW_DONE_CHECK: "   " }]) {
    const r = t.run(input("s1"), env);
    assert.equal(r.code, 0, JSON.stringify(env));
    assert.match(r.err, /done check/);
  }
  t.branch("bfw/r1/a");
  const cloud = t.run(input("s2"));
  assert.equal(cloud.code, 0, "on a task branch with nothing passed in");
  assert.match(cloud.err, /done check/);
});

test("H8 the lead on the integration branch, and anyone on another branch, still gets check.sh", () => {
  const t = repo(FAIL);
  assert.equal(t.run(input("s1")).code, 2);
  t.branch("bfw/r1/main");
  assert.equal(t.run(input("s2")).code, 2);
  t.branch("bfwx/r1/a");
  assert.equal(t.run(input("s3")).code, 2);
  t.branch("feature/bfw/r1/a");
  assert.equal(t.run(input("s4")).code, 2);
});

test("H9 what the check leaves running is stopped when it ends, pass or fail", () => {
  for (const tail of ["exit 0", "exit 1"]) {
    const t = repo(undefined);
    const pidFile = join(t.tmp, "left.pid");
    const r = t.run(input("s1"), { BFW_TASK: "a", BFW_DONE_CHECK: `sleep 60 & echo $! > '${pidFile}'; (sleep 61 &); ${tail}` });
    assert.equal(r.code, tail === "exit 0" ? 0 : 2, r.err);
    const pid = Number(readFileSync(pidFile, "utf8"));
    let alive = true;
    try {
      process.kill(pid, 0);
    } catch {
      alive = false;
    }
    assert.ok(!alive, `the check's child ${pid} is still running after: ${tail}`);
  }
});

test("H10 the template gives the hook room for a build and a browser check", () => {
  const settings = JSON.parse(readFileSync(new URL("../skills/setup/templates/settings.json", import.meta.url), "utf8"));
  assert.ok(settings.hooks.Stop[0].hooks[0].timeout >= 600);
});

test("H11 a check that ignores SIGTERM is killed when Claude stops the hook", () => {
  const t = repo(undefined);
  const pidFile = join(t.tmp, "stubborn.pid");
  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_PROJECT_DIR: t.project, TMPDIR: t.tmp, BFW_TASK: "a", BFW_DONE_CHECK: `trap '' TERM; sleep 30 & echo $! > '${pidFile}'; wait` };
  const r = spawnSync("sh", [HOOK], { cwd: t.project, input: input("s9"), encoding: "utf8", env, timeout: 1500 });
  assert.ok(r.error, "the hook was stopped");
  spawnSync("sleep", ["2"]);
  const pid = Number(readFileSync(pidFile, "utf8"));
  let alive = true;
  try {
    process.kill(pid, 0);
  } catch {
    alive = false;
  }
  assert.ok(!alive, `the check's ${pid} outlived the hook`);
});

test("H12 workers arriving with one session id keep separate try counts, one per task", () => {
  const t = repo(PASS);
  const fail = { BFW_DONE_CHECK: "echo nope; exit 1" };
  for (let i = 1; i <= 3; i++) {
    assert.equal(t.run(input("lead"), { ...fail, BFW_TASK: "a" }).code, 2);
    const b = t.run(input("lead"), { ...fail, BFW_TASK: "b" });
    assert.equal(b.code, 2);
    assert.match(b.err, new RegExp(`try ${i} of 3`));
  }
  assert.equal(t.run(input("lead"), { ...fail, BFW_TASK: "a" }).code, 0, "a's 4th gives up");
  assert.equal(t.run(input("lead"), { ...fail, BFW_TASK: "b" }).code, 0, "b's 4th gives up");
});

test("H13 a runner's session isn't held by check.sh, but a worker on the runner's machine still gets its done check", () => {
  const t = repo(FAIL);
  mkdirSync(join(t.project, ".bfw"), { recursive: true });
  writeFileSync(join(t.project, ".bfw", "runner-session"), "r1 r1\n");
  const r = t.run(input("runner"));
  assert.equal(r.code, 0, r.err);
  assert.match(r.err, /a runner's session/);
  const w = t.run(input("runner"), { BFW_TASK: "a", BFW_DONE_CHECK: "exit 1" });
  assert.equal(w.code, 2, "a worker is checked");
});
