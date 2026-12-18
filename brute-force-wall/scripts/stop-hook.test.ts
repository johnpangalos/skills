// Tests the setup skill's Stop hook template against a throwaway repo:
// `node --test "brute-force-wall/scripts/*.test.ts"`, from the repo root.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
  const run = (stdin: string) => {
    const r = spawnSync("sh", [HOOK], { cwd: project, input: stdin, encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: project, TMPDIR: tmp } });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const status = () => git("status", "--porcelain").stdout;
  return { project, tmp, run, status };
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
