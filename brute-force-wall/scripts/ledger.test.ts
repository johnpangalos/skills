// Tests the ledger and cleanup CLI against throwaway git repos, with fake `claude` and `gh`:
// `node --test "brute-force-wall/scripts/*.test.ts"`, from the repo root.
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const CLI = new URL("./ledger.ts", import.meta.url).pathname;
// The macOS sandbox blocks ps. Where it does, the engine can't check a pid's identity and must
// refuse to signal it; where ps works, it checks and signals. Run the suite in both places.
const PS = spawnSync("ps", ["-o", "pid=", "-p", String(process.pid)]).status === 0;
const roots: string[] = [];
const children: ChildProcess[] = [];
after(() => {
  children.forEach(c => c.kill("SIGKILL"));
  roots.forEach(r => rmSync(r, { recursive: true, force: true }));
});

// A process to ledger; killed at the end even if its test fails early.
function sleeper(seconds: number): ChildProcess {
  const c = spawn("sleep", [String(seconds)]);
  children.push(c);
  return c;
}

type Run = { code: number | null; out: string; err: string };

function scratch(): string {
  const root = mkdtempSync(join(tmpdir(), "bfw-ledger-"));
  roots.push(root);
  return root;
}

function sh(cwd: string, ...argv: string[]): string {
  const r = spawnSync(argv[0]!, argv.slice(1), { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${argv.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

// A repo with one commit on main, a ledger dir for run "r1", and fakes that log their argv.
function setUp() {
  const root = scratch();
  const repo = join(root, "repo");
  mkdirSync(repo);
  sh(repo, "git", "init", "-q", "-b", "main");
  sh(repo, "git", "config", "user.email", "t@example.invalid");
  sh(repo, "git", "config", "user.name", "t");
  writeFileSync(join(repo, "a.txt"), "a\n");
  sh(repo, "git", "add", "-A");
  sh(repo, "git", "commit", "-qm", "init");
  const dir = join(root, ".bfw", "r1");
  const calls = join(root, "calls.log");
  const fake = (name: string) => {
    const path = join(root, name);
    writeFileSync(path, `#!/bin/sh\nprintf '%s ' ${name} "$@" >> '${calls}'\necho >> '${calls}'\n`);
    chmodSync(path, 0o755);
    return path;
  };
  const env = { ...process.env, BFW_CLAUDE: fake("claude"), BFW_GH: fake("gh"), BFW_GRACE_MS: "300" };
  const run = (...args: string[]): Run => {
    const r = spawnSync(process.execPath, [CLI, ...args, "--dir", dir], { cwd: repo, encoding: "utf8", env });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const calls_ = () => (existsSync(calls) ? readFileSync(calls, "utf8") : "");
  return { root, repo, dir, run, calls: calls_ };
}

function idOf(r: Run): string {
  assert.equal(r.code, 0, r.err);
  const id = r.out.trim();
  assert.match(id, /^[a-z0-9-]+$/);
  return id;
}

function list(run: (...a: string[]) => Run): Array<Record<string, any>> {
  const r = run("list", "--json");
  assert.equal(r.code, 0, r.err);
  return JSON.parse(r.out);
}

function addWorktree(repo: string, root: string, branch: string): string {
  const path = join(root, branch.replaceAll("/", "-"));
  sh(repo, "git", "worktree", "add", "-q", "-b", branch, path);
  return path;
}

// ---------- ledger ----------

test("L1 plan appends a planned record and prints its id", () => {
  const { repo, run } = setUp();
  const id = idOf(run("plan", "branch", "--repo", repo, "--name", "bfw/r1/t1", "--task", "t1"));
  const [rec] = list(run);
  assert.equal(rec!.id, id);
  assert.equal(rec!.state, "planned");
  assert.equal(rec!.kind, "branch");
  assert.equal(rec!.name, "bfw/r1/t1");
});

test("L1 missing field, empty value or unknown kind is refused and appends nothing", () => {
  const { repo, run } = setUp();
  for (const args of [
    ["plan", "worktree", "--repo", repo, "--path", "/x"], // no branch
    ["plan", "branch", "--repo", repo, "--name", ""],
    ["plan", "spaceship", "--id", "x"],
    ["plan", "branch", "--repo", repo, "--name"], // flag with no value
  ]) {
    const r = run(...args);
    assert.equal(r.code, 1, `${args.join(" ")} should fail`);
    assert.notEqual(r.err, "");
  }
  assert.deepEqual(list(run), []);
});

test("L1 a path with spaces round-trips", () => {
  const { run } = setUp();
  idOf(run("plan", "claude-data", "--path", "/tmp/a b/c"));
  assert.equal(list(run)[0]!.path, join(realpathSync("/tmp"), "a b/c"), "the real path of the nearest existing parent");
});

test("L2 transitions, and refused transitions append nothing", () => {
  const { repo, run } = setUp();
  const id = idOf(run("plan", "branch", "--repo", repo, "--name", "bfw/r1/x"));
  assert.equal(run("live", id).code, 0);
  assert.equal(run("kept", id).code, 1, "kept needs a reason");
  assert.equal(run("released", id).code, 0);
  assert.equal(run("live", id).code, 1, "a released record can't move");
  assert.equal(run("live", "nope").code, 1);
  assert.equal(list(run)[0]!.state, "released");
});

test("L2 live on a process records its start time and command", () => {
  const { run } = setUp();
  const child = sleeper(30);
  try {
    const id = idOf(run("plan", "process", "--pid", String(child.pid)));
    assert.equal(run("live", id).code, 0);
    const rec = list(run)[0]!;
    assert.equal(rec.state, "live");
    if (PS) {
      assert.ok(rec.started, "start time recorded");
      assert.match(rec.command, /sleep 30/);
    } else {
      assert.equal(rec.started, undefined, "nothing to record without ps");
    }
  } finally {
    child.kill("SIGKILL");
  }
});

test("L3 8 writers at once lose no records", async () => {
  const { repo, dir } = setUp();
  const writer = (n: number) =>
    new Promise<void>((resolve, reject) => {
      const script = `for i in $(seq 1 50); do "${process.execPath}" "${CLI}" plan branch --repo "${repo}" --name "w${n}-$i" --dir "${dir}" > /dev/null || exit 1; done`;
      const p = spawn("sh", ["-c", script]);
      p.on("exit", code => (code === 0 ? resolve() : reject(new Error(`writer ${n} exited ${code}`))));
    });
  await Promise.all([...Array(8).keys()].map(writer));
  const lines = readFileSync(join(dir, "ledger.jsonl"), "utf8").trim().split("\n");
  assert.equal(lines.length, 400);
  lines.forEach(l => JSON.parse(l));
}, );

test("L4 a record appended after a crash mid-line is kept, and a line that isn't a record is skipped", () => {
  const { repo, dir, run } = setUp();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "ledger.jsonl"), 'null\n[1]\n{"op":"plan","id":"zz","kind":"bran');
  const id = idOf(run("plan", "branch", "--repo", repo, "--name", "ok"));
  const r = run("list", "--json");
  assert.equal(r.code, 0, r.err);
  assert.match(r.err, /skipped/i);
  assert.deepEqual(JSON.parse(r.out).map((x: { id: string }) => x.id), [id]);
  assert.equal(run("live", id).code, 0);
});

test("L4 a truncated last line is skipped with a warning", () => {
  const { repo, dir, run } = setUp();
  idOf(run("plan", "branch", "--repo", repo, "--name", "ok"));
  appendFileSync(join(dir, "ledger.jsonl"), '{"op":"plan","id":"half');
  const r = run("list", "--json");
  assert.equal(r.code, 0);
  assert.match(r.err, /skipped/i);
  assert.equal(JSON.parse(r.out).length, 1);
});

test("L5 live on a dir writes the run's marker", () => {
  const { root, dir, run } = setUp();
  const d = join(root, "tmpdir");
  const id = idOf(run("plan", "dir", "--path", d));
  mkdirSync(d);
  assert.equal(run("live", id).code, 0);
  assert.equal(readFileSync(join(d, ".bfw-owned"), "utf8").trim(), realpathSync(dir), "the run folder's full path, not just its name");
});

test("L5 a dir record is only for a folder the run creates: an existing folder or link is refused", () => {
  const { root, dir, run } = setUp();
  const victim = join(root, "victim");
  mkdirSync(victim);
  writeFileSync(join(victim, "notes.txt"), "x\n");
  symlinkSync(victim, join(root, "link"));
  for (const p of [victim, join(root, "link")]) {
    const r = run("plan", "dir", "--path", p);
    assert.equal(r.code, 1, p);
    assert.match(r.err, /already exists/);
  }
  assert.ok(!existsSync(join(dir, "ledger.jsonl")) || list(run).length === 0);
  // planned while missing, then a link appears in its place: live refuses to mark through it
  const later = join(root, "later");
  const id = idOf(run("plan", "dir", "--path", later));
  symlinkSync(victim, later);
  assert.equal(run("live", id).code, 1);
  assert.ok(!existsSync(join(victim, ".bfw-owned")));
});

test("L2 identity fields can't change after plan, by live or by a hand-written update", () => {
  const { root, dir, run } = setUp();
  const mine = join(root, "mine");
  const victim = join(root, "victim");
  const id = idOf(run("plan", "dir", "--path", mine));
  mkdirSync(mine);
  const r = run("live", id, "--path", victim);
  assert.equal(r.code, 1);
  assert.match(r.err, /path/);
  appendFileSync(join(dir, "ledger.jsonl"), JSON.stringify({ op: "update", id, at: new Date().toISOString(), fields: { path: victim } }) + "\n");
  assert.equal(list(run)[0]!.path, realpathSync(mine));
});

test("C2 a folder marked by a same-named run elsewhere is not ours", () => {
  const a = setUp();
  const b = setUp(); // also a run called r1, in another folder
  const shared = join(a.root, "shared");
  const ida = idOf(a.run("plan", "dir", "--path", shared));
  mkdirSync(shared);
  a.run("live", ida);
  mkdirSync(b.dir, { recursive: true });
  appendFileSync(join(b.dir, "ledger.jsonl"), JSON.stringify({ op: "plan", id: "dir-0000", kind: "dir", at: new Date().toISOString(), fields: { path: realpathSync(shared) } }) + "\n");
  appendFileSync(join(b.dir, "ledger.jsonl"), JSON.stringify({ op: "state", id: "dir-0000", state: "live", at: new Date().toISOString() }) + "\n");
  assert.equal(b.run("cleanup", "--apply").code, 0);
  assert.ok(existsSync(shared));
  assert.match(list(b.run)[0]!.reason, /not ours/);
});

// ---------- reconcile ----------

test("R1 planned+exists becomes live, live+gone becomes gone, dirty worktree reported", () => {
  const { root, repo, run } = setUp();
  const wt = addWorktree(repo, root, "bfw/r1/t1");
  const a = idOf(run("plan", "worktree", "--repo", repo, "--path", wt, "--branch", "bfw/r1/t1"));
  const b = idOf(run("plan", "branch", "--repo", repo, "--name", "bfw/r1/gone"));
  sh(repo, "git", "branch", "bfw/r1/gone");
  run("live", b);
  sh(repo, "git", "branch", "-D", "bfw/r1/gone");
  writeFileSync(join(wt, "dirty.txt"), "x");
  const r = run("reconcile", "--json");
  assert.equal(r.code, 0, r.err);
  const rep = JSON.parse(r.out);
  const byId = Object.fromEntries(list(run).map(x => [x.id, x]));
  assert.equal(byId[a]!.state, "live");
  assert.equal(byId[b]!.state, "gone");
  assert.ok(rep.dirty.includes(a));
});

test("R2 run-prefixed worktrees and branches not in the ledger are orphans, left alone", () => {
  const { root, repo, run } = setUp();
  const wt = addWorktree(repo, root, "bfw/r1/stray");
  sh(repo, "git", "branch", "bfw/r1/lonely");
  sh(repo, "git", "branch", "bfw/r2/other-run");
  sh(repo, "git", "branch", "feature/mine");
  idOf(run("plan", "branch", "--repo", repo, "--name", "bfw/r1/known"));
  const rep = JSON.parse(run("reconcile", "--json", "--repo", repo).out);
  const names = rep.orphans.map((o: any) => o.branch ?? o.name).sort();
  assert.deepEqual(names, ["bfw/r1/lonely", "bfw/r1/stray"]);
  assert.ok(existsSync(wt));
  assert.match(sh(repo, "git", "branch", "--list", "bfw/r1/lonely"), /lonely/);
});

test("R3 a reused pid is gone and never signalled", () => {
  const { dir, run } = setUp();
  const child = sleeper(30);
  try {
    const id = idOf(run("plan", "process", "--pid", String(child.pid)));
    run("live", id);
    // Pretend the recorded process was a different one with the same pid.
    appendFileSync(join(dir, "ledger.jsonl"), JSON.stringify({ op: "update", id, at: new Date().toISOString(), fields: { command: "node something-else" } }) + "\n");
    run("reconcile");
    assert.equal(list(run)[0]!.state, PS ? "gone" : "live");
    const c = run("cleanup", "--apply");
    if (!PS) assert.match(c.out, /ps (was|is) unavailable/);
    assert.equal(child.exitCode, null);
    assert.ok(child.kill(0), "still alive");
  } finally {
    child.kill("SIGKILL");
  }
});

// ---------- cleanup ----------

function world() {
  const s = setUp();
  const { root, repo, run } = s;
  const clean = addWorktree(repo, root, "bfw/r1/clean");
  const dirty = addWorktree(repo, root, "bfw/r1/dirty");
  writeFileSync(join(dirty, "wip.txt"), "unsaved work\n");
  sh(repo, "git", "branch", "bfw/r1/merged");
  sh(repo, "git", "branch", "bfw/r1/unmerged");
  sh(repo, "git", "checkout", "-q", "bfw/r1/unmerged");
  writeFileSync(join(repo, "b.txt"), "b\n");
  sh(repo, "git", "add", "-A");
  sh(repo, "git", "commit", "-qm", "unmerged work");
  sh(repo, "git", "checkout", "-q", "main");
  const ours = join(root, "ours");
  const theirs = join(root, "theirs");
  const child = sleeper(60);
  const ids: Record<string, string> = {};
  const add = (key: string, ...args: string[]) => {
    ids[key] = idOf(run("plan", ...args));
    assert.equal(run("live", ids[key]!).code, 0);
  };
  add("clean", "worktree", "--repo", repo, "--path", clean, "--branch", "bfw/r1/clean");
  add("dirty", "worktree", "--repo", repo, "--path", dirty, "--branch", "bfw/r1/dirty");
  add("merged", "branch", "--repo", repo, "--name", "bfw/r1/merged");
  add("unmerged", "branch", "--repo", repo, "--name", "bfw/r1/unmerged");
  ids.ours = idOf(run("plan", "dir", "--path", ours));
  mkdirSync(ours);
  assert.equal(run("live", ids.ours).code, 0);
  ids.theirs = idOf(run("plan", "dir", "--path", theirs));
  mkdirSync(theirs);
  writeFileSync(join(theirs, ".bfw-owned"), "/elsewhere/.bfw/r9\n"); // another run got there first
  run("live", ids.theirs!); // writes no marker over another run's
  add("proc", "process", "--pid", String(child.pid));
  add("data", "claude-data", "--path", join(root, "workspace"));
  add("remote", "remote-branch", "--repo", repo, "--remote", "origin", "--name", "bfw/r1/remote");
  add("pr", "pr", "--repo", repo, "--number", "12");
  add("cloud", "cloud-session", "--session", "session_abc");
  return { ...s, clean, dirty, ours, theirs, child, ids };
}

test("C1 without --apply nothing changes", () => {
  const w = world();
  try {
    const before = sh(w.repo, "git", "worktree", "list") + sh(w.repo, "git", "branch");
    const r = w.run("cleanup");
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /dry run/i);
    assert.equal(sh(w.repo, "git", "worktree", "list") + sh(w.repo, "git", "branch"), before);
    assert.ok(existsSync(w.ours));
    assert.ok(w.child.kill(0));
    assert.equal(w.calls(), "");
    assert.ok(list(w.run).every(x => x.state === "live" || x.id === w.ids.theirs));
  } finally {
    w.child.kill("SIGKILL");
  }
});

test("C2 --apply releases what is safe and keeps what holds work", async () => {
  const w = world();
  try {
    const r = w.run("cleanup", "--apply");
    const st = Object.fromEntries(list(w.run).map(x => [x.id, x]));
    if (PS) {
      assert.equal(st[w.ids.proc!]!.state, "released");
      await new Promise(res => setTimeout(res, 100));
      assert.notEqual(w.child.exitCode ?? w.child.signalCode, null, "process stopped");
    } else {
      assert.equal(st[w.ids.proc!]!.state, "live", "never signalled unverified");
      assert.match(st[w.ids.proc!]!.error, /ps (was|is) unavailable/);
      assert.ok(w.child.kill(0), "still running");
    }
    assert.equal(st[w.ids.clean!]!.state, "released");
    assert.ok(!existsSync(w.clean));
    assert.equal(st[w.ids.dirty!]!.state, "kept");
    assert.match(st[w.ids.dirty!]!.reason, /uncommitted/);
    assert.equal(readFileSync(join(w.dirty, "wip.txt"), "utf8"), "unsaved work\n");
    assert.equal(st[w.ids.merged!]!.state, "released");
    assert.equal(sh(w.repo, "git", "branch", "--list", "bfw/r1/merged"), "");
    assert.equal(st[w.ids.unmerged!]!.state, "kept");
    assert.match(st[w.ids.unmerged!]!.reason, /unmerged/);
    assert.match(sh(w.repo, "git", "branch", "--list", "bfw/r1/unmerged"), /unmerged/);
    assert.equal(st[w.ids.ours!]!.state, "released");
    assert.ok(!existsSync(w.ours));
    assert.equal(st[w.ids.theirs!]!.state, "kept");
    assert.match(st[w.ids.theirs!]!.reason, /not ours/);
    assert.ok(existsSync(w.theirs));
    assert.equal(st[w.ids.data!]!.state, "released");
    assert.match(w.calls(), new RegExp(`claude purge -y ${join(realpathSync(w.root), "workspace")}`));
    // C3: remote things wait for --include-remote; the cloud session is always manual.
    assert.equal(st[w.ids.remote!]!.state, "live");
    assert.equal(st[w.ids.pr!]!.state, "live");
    assert.doesNotMatch(w.calls(), /gh /);
    assert.equal(st[w.ids.cloud!]!.state, "live");
    assert.match(r.out, /session_abc/);
    assert.equal(r.code, PS ? 0 : 1, r.err);
  } finally {
    w.child.kill("SIGKILL");
  }
});

test("C3 --include-remote closes the pr and deletes only a merged remote branch", () => {
  const s = setUp();
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  sh(s.repo, "git", "push", "-q", "origin", "main");
  sh(s.repo, "git", "push", "-q", "origin", "main:bfw/r1/merged");
  sh(s.repo, "git", "checkout", "-q", "-b", "side");
  writeFileSync(join(s.repo, "c.txt"), "c\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "side");
  sh(s.repo, "git", "push", "-q", "origin", "side:bfw/r1/unmerged");
  sh(s.repo, "git", "checkout", "-q", "main");
  sh(s.repo, "git", "fetch", "-q", "origin");
  const m = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/merged"));
  const u = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/unmerged"));
  const p = idOf(s.run("plan", "pr", "--repo", s.repo, "--number", "12"));
  const c = idOf(s.run("plan", "cloud-session", "--session", "session_abc"));
  [m, u, p, c].forEach(id => s.run("live", id));
  const r = s.run("cleanup", "--apply", "--include-remote");
  assert.equal(r.code, 0, r.err);
  const st = Object.fromEntries(list(s.run).map(x => [x.id, x]));
  assert.equal(st[m]!.state, "released");
  assert.equal(st[u]!.state, "kept");
  assert.equal(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/merged"), "");
  assert.notEqual(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/unmerged"), "");
  assert.equal(st[p]!.state, "released");
  assert.match(s.calls(), /gh pr close 12/);
  assert.equal(st[c]!.state, "asked", "the cloud session was asked to archive itself, which isn't proof it did");
  assert.match(r.out, /asked\t.*session_abc.*https:\/\/claude\.ai\/code\/session_abc/);
  assert.match(s.calls(), /claude -p .*archive_session.* --cloud session_abc/);
});

test("C9 a remote branch with --into is deleted once merged into that ref, not HEAD", () => {
  const s = setUp();
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  sh(s.repo, "git", "checkout", "-q", "-b", "bfw/r1/t");
  writeFileSync(join(s.repo, "t.txt"), "t\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "task");
  sh(s.repo, "git", "push", "-q", "origin", "bfw/r1/t");
  sh(s.repo, "git", "checkout", "-q", "-b", "bfw/r1/main", "main");
  sh(s.repo, "git", "merge", "-q", "--no-ff", "--no-edit", "bfw/r1/t");
  sh(s.repo, "git", "checkout", "-q", "main");
  const into = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/t", "--into", "bfw/r1/main"));
  s.run("live", into);
  assert.equal(s.run("cleanup", "--apply", "--include-remote").code, 0);
  assert.equal(list(s.run)[0]!.state, "released");
  assert.equal(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/t"), "");
});

test("C9 an empty report commit at the tip is skipped, but one that is a merge is not: its other parent may be unmerged work", () => {
  const s = setUp();
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  sh(s.repo, "git", "checkout", "-q", "-b", "side");
  writeFileSync(join(s.repo, "q.txt"), "hidden\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "hidden work");
  for (const [name, merge] of [["plain", false], ["merged", true]] as const) {
    sh(s.repo, "git", "checkout", "-q", "-b", `bfw/r1/${name}`, "main");
    writeFileSync(join(s.repo, `${name}.txt`), "work\n");
    sh(s.repo, "git", "add", "-A");
    sh(s.repo, "git", "commit", "-qm", "work");
    const work = sh(s.repo, "git", "rev-parse", "HEAD");
    if (merge) sh(s.repo, "git", "merge", "-q", "-s", "ours", "--no-ff", "-m", "bfw-report", "side");
    else sh(s.repo, "git", "commit", "-q", "--allow-empty", "-m", "bfw-report");
    sh(s.repo, "git", "push", "-q", "origin", `bfw/r1/${name}`);
    sh(s.repo, "git", "checkout", "-q", "main");
    sh(s.repo, "git", "merge", "-q", "--no-ff", "--no-edit", work);
  }
  const ids = ["plain", "merged"].map(n => idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", `bfw/r1/${n}`)));
  ids.forEach(id => s.run("live", id));
  assert.equal(s.run("cleanup", "--apply", "--include-remote").code, 0);
  const st = Object.fromEntries(list(s.run).map(x => [x.id, x.state]));
  assert.equal(st[ids[0]!], "released");
  assert.equal(st[ids[1]!], "kept");
  assert.notEqual(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/merged"), "");
});

test("C4 a second --apply does nothing", () => {
  const w = world();
  try {
    w.run("cleanup", "--apply");
    const ledger = readFileSync(join(w.dir, "ledger.jsonl"), "utf8");
    const calls = w.calls();
    const r = w.run("cleanup", "--apply");
    assert.equal(r.code, PS ? 0 : 1, r.err);
    assert.equal(readFileSync(join(w.dir, "ledger.jsonl"), "utf8"), ledger);
    assert.equal(w.calls(), calls);
  } finally {
    w.child.kill("SIGKILL");
  }
});

test("C5 one failure leaves that record live, the rest still run, exit 1; a later run finishes", () => {
  const s = setUp();
  const wt = addWorktree(s.repo, s.root, "bfw/r1/locked");
  sh(s.repo, "git", "worktree", "lock", wt);
  const w = idOf(s.run("plan", "worktree", "--repo", s.repo, "--path", wt, "--branch", "bfw/r1/locked"));
  const d = join(s.root, "d");
  const di = idOf(s.run("plan", "dir", "--path", d));
  mkdirSync(d);
  s.run("live", w);
  s.run("live", di);
  const r = s.run("cleanup", "--apply");
  assert.equal(r.code, 1);
  let st = Object.fromEntries(list(s.run).map(x => [x.id, x]));
  assert.equal(st[w]!.state, "live");
  assert.ok(st[w]!.error, "error recorded");
  assert.equal(st[di]!.state, "released");
  sh(s.repo, "git", "worktree", "unlock", wt);
  assert.equal(s.run("cleanup", "--apply").code, 0);
  st = Object.fromEntries(list(s.run).map(x => [x.id, x]));
  assert.equal(st[w]!.state, "released");
});

test("C6 nothing outside the ledger is touched", () => {
  const s = setUp();
  const wt = addWorktree(s.repo, s.root, "bfw/r1/not-ledgered");
  sh(s.repo, "git", "branch", "bfw/r1/also-not");
  const r = s.run("cleanup", "--apply");
  assert.equal(r.code, 0, r.err);
  assert.ok(existsSync(wt));
  assert.match(sh(s.repo, "git", "branch", "--list", "bfw/r1/also-not"), /also-not/);
});

test("C9 a worktree now on another branch than the ledger says is kept, not removed", () => {
  const s = setUp();
  const path = addWorktree(s.repo, s.root, "bfw/r1/t1");
  const id = idOf(s.run("plan", "worktree", "--repo", s.repo, "--path", path, "--branch", "bfw/r1/t1"));
  s.run("live", id);
  sh(path, "git", "switch", "-q", "-c", "someone-elses");
  const r = s.run("cleanup", "--apply");
  assert.equal(r.code, 0, r.err);
  const rec = list(s.run)[0]!;
  assert.equal(rec.state, "kept");
  assert.match(rec.reason, /someone-elses/);
  assert.ok(existsSync(path));
});

// Ignored files: git's own "clean" lets `git worktree remove` delete them. Cleanup removes a
// worktree only when every ignored file in it is rebuildable or one the run copied in.
function ignoredWorld(extra: (repo: string, path: string) => void, ...planArgs: string[]) {
  const s = setUp();
  writeFileSync(join(s.repo, ".git", "info", "exclude"), "node_modules/\ndist/\n.env\n.cache/\n*.sqlite\n");
  const path = addWorktree(s.repo, s.root, "bfw/r1/t1");
  extra(s.repo, path);
  const id = idOf(s.run("plan", "worktree", "--repo", s.repo, "--path", path, "--branch", "bfw/r1/t1", ...planArgs));
  s.run("live", id);
  const r = s.run("cleanup", "--apply");
  return { ...s, path, r, rec: list(s.run)[0]! };
}

test("C10 a worktree whose ignored files are all rebuildable is removed", () => {
  const w = ignoredWorld((_, p) => {
    mkdirSync(join(p, "node_modules", "x"), { recursive: true });
    writeFileSync(join(p, "node_modules", "x", "i.js"), "");
    mkdirSync(join(p, "packages", "a", "dist"), { recursive: true });
    writeFileSync(join(p, "packages", "a", "dist", "out.js"), "");
  });
  assert.equal(w.r.code, 0, w.r.err);
  assert.equal(w.rec.state, "released");
  assert.ok(!existsSync(w.path));
});

test("C10 Claude Code's own .claude/.cc-writes/ in a worker's worktree is rebuildable", () => {
  const w = ignoredWorld((repo, p) => {
    appendFileSync(join(repo, ".git", "info", "exclude"), "**/.claude/.cc-writes/\n");
    mkdirSync(join(p, ".claude", ".cc-writes"), { recursive: true });
    writeFileSync(join(p, ".claude", ".cc-writes", "w1"), "");
  });
  assert.equal(w.r.code, 0, w.r.err);
  assert.equal(w.rec.state, "released", w.rec.reason);
  assert.ok(!existsSync(w.path));
});

test("C10 an ignored folder holding only copied files is removed; one more file in it keeps the worktree", () => {
  const make = (extra: boolean) => ignoredWorld((repo, p) => {
    appendFileSync(join(repo, ".git", "info", "exclude"), "config/\n");
    mkdirSync(join(p, "config", "deep"), { recursive: true });
    writeFileSync(join(p, "config", "deep", "local.json"), "{}");
    if (extra) writeFileSync(join(p, "config", "notes.txt"), "mine");
  }, "--copied", "config/deep/local.json");
  const clean = make(false);
  assert.equal(clean.rec.state, "released", clean.rec.reason);
  const kept = make(true);
  assert.equal(kept.rec.state, "kept");
  assert.match(kept.rec.reason, /config\/notes\.txt/);
});

test("C10 an ignored file that isn't rebuildable keeps the worktree, untouched, and names the file", () => {
  const w = ignoredWorld((_, p) => {
    mkdirSync(join(p, "node_modules"));
    writeFileSync(join(p, ".env"), "SECRET=1\n");
    writeFileSync(join(p, "local.sqlite"), "db");
  });
  assert.equal(w.r.code, 0, w.r.err);
  assert.equal(w.rec.state, "kept");
  assert.match(w.rec.reason, /\.env/);
  assert.match(w.rec.reason, /local\.sqlite/);
  assert.equal(readFileSync(join(w.path, ".env"), "utf8"), "SECRET=1\n");
});

test("C11 a keep cleanup decided is tried again once its cause is gone; a repeat keep logs nothing", () => {
  const w = ignoredWorld((_, p) => writeFileSync(join(p, ".env"), "SECRET=1\n"));
  assert.equal(w.rec.state, "kept");
  const lines = () => readFileSync(join(w.dir, "ledger.jsonl"), "utf8").trim().split("\n").length;
  const before = lines();
  assert.equal(w.run("cleanup", "--apply").code, 0);
  assert.equal(lines(), before, "the same keep again adds no line");
  rmSync(join(w.path, ".env"));
  const again = w.run("cleanup", "--apply", "--id", w.rec.id);
  assert.equal(again.code, 0, again.err);
  assert.equal(list(w.run)[0]!.state, "released");
  assert.ok(!existsSync(w.path));
});

test("C11 a keep asked for with kept --reason is not retried, even when named", () => {
  const s = setUp();
  const path = addWorktree(s.repo, s.root, "bfw/r1/t1");
  const id = idOf(s.run("plan", "worktree", "--repo", s.repo, "--path", path, "--branch", "bfw/r1/t1"));
  s.run("live", id);
  assert.equal(s.run("kept", id, "--reason", "the user wants it").code, 0);
  assert.equal(s.run("cleanup", "--apply").code, 0);
  assert.equal(s.run("cleanup", "--apply", "--id", id).code, 0);
  assert.equal(list(s.run)[0]!.state, "kept");
  assert.ok(existsSync(path));
});

test("C10 the repo's BRUTE_FORCE_WALL.md adds to the rebuildable list", () => {
  const w = ignoredWorld(repo => {
    writeFileSync(join(repo, "BRUTE_FORCE_WALL.md"), "# x\n\n## Rebuildable\n\n- `.cache/`: the bundler's cache\n\n## Standing criteria\n\n- `.env` is not listed here\n");
  }, "--copied", "nothing");
  // the file is read from the main checkout; the worktree was cut before it existed
  assert.equal(w.rec.state, "released", w.r.out);
  const w2 = ignoredWorld((repo, p) => {
    writeFileSync(join(repo, "BRUTE_FORCE_WALL.md"), "## Rebuildable\n\n- `.cache/`\n\n## Standing criteria\n\n- `.env`\n");
    mkdirSync(join(p, ".cache"));
    writeFileSync(join(p, ".cache", "c"), "");
    writeFileSync(join(p, ".env"), "x");
  });
  assert.equal(w2.rec.state, "kept", "only the Rebuildable section counts");
  assert.doesNotMatch(w2.rec.reason, /\.cache/);
});

test("C10 only list items count: a name mentioned in prose under Rebuildable doesn't", () => {
  const w = ignoredWorld((repo, p) => {
    writeFileSync(join(repo, "BRUTE_FORCE_WALL.md"), "## Rebuildable\n\nNever list `.env` here.\n\n- `.cache/`\n");
    writeFileSync(join(p, ".env"), "x");
  });
  assert.equal(w.rec.state, "kept");
  assert.match(w.rec.reason, /\.env/);
});

test("C10 an ignored file inside a folder that merely shares a rebuildable name is not rebuildable", () => {
  const w = ignoredWorld((_, p) => {
    mkdirSync(join(p, "src", "build"), { recursive: true });
    writeFileSync(join(p, "src", "build", "local.sqlite"), "db"); // ignored by *.sqlite, not by build/
    writeFileSync(join(p, "name with\nnewline.sqlite"), "db");
  });
  assert.equal(w.rec.state, "kept");
  assert.match(w.rec.reason, /src\/build\/local\.sqlite/);
  assert.match(w.rec.reason, /newline\.sqlite/);
});

test("C10 a file the run copied in (--copied) doesn't keep the worktree", () => {
  const w = ignoredWorld((_, p) => {
    writeFileSync(join(p, ".env"), "copied from the main checkout");
    mkdirSync(join(p, "config"));
    writeFileSync(join(p, "config", "local.sqlite"), "copied too");
  }, "--copied", ".env,config/local.sqlite");
  assert.equal(w.rec.state, "released", w.r.out);
  assert.ok(!existsSync(w.path));
});

test("C7 Claude data is purged before its folder is deleted, by the folder's real path", () => {
  const s = setUp();
  const ws = join(s.root, "workspace");
  // Like the real `claude purge`, the fake fails once the folder is gone.
  writeFileSync(join(s.root, "claude"), `#!/bin/sh\n[ -d "$3" ] || { echo "No Claude Code project data found for $3" >&2; exit 1; }\nprintf '%s ' claude "$@" >> '${join(s.root, "calls.log")}'\necho >> '${join(s.root, "calls.log")}'\n`);
  const d = idOf(s.run("plan", "dir", "--path", ws));
  const c = idOf(s.run("plan", "claude-data", "--path", ws));
  mkdirSync(ws);
  s.run("live", d);
  s.run("live", c);
  assert.equal(list(s.run).find(x => x.id === c)!.path, realpathSync(ws), "real path recorded");
  const r = s.run("cleanup", "--apply");
  assert.equal(r.code, 0, r.out + r.err);
  assert.ok(list(s.run).every(x => x.state === "released"));
  assert.ok(!existsSync(ws));
});

test("C8 claude-data also removes Claude Code's temp folder for that path, and only that one", () => {
  const s = setUp();
  const ws = join(s.root, "workspace");
  mkdirSync(ws);
  const tmpRoot = join(s.root, "claude-tmp");
  const mangled = realpathSync(ws).replace(/[^A-Za-z0-9-]/g, "-");
  mkdirSync(join(tmpRoot, mangled, "session-1", "tasks"), { recursive: true });
  mkdirSync(join(tmpRoot, `${mangled}-other`), { recursive: true });
  const c = idOf(s.run("plan", "claude-data", "--path", ws));
  s.run("live", c);
  const r = spawnSync(process.execPath, [CLI, "cleanup", "--apply", "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: { ...process.env, BFW_CLAUDE: join(s.root, "claude"), BFW_CLAUDE_TMP: tmpRoot } });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!existsSync(join(tmpRoot, mangled)));
  assert.ok(existsSync(join(tmpRoot, `${mangled}-other`)), "a neighbour with a longer name stays");
});

// ---------- audit ----------

test("A1 audit passes only when everything is released, gone or kept with a reason", () => {
  const s = setUp();
  sh(s.repo, "git", "branch", "bfw/r1/b");
  const id = idOf(s.run("plan", "branch", "--repo", s.repo, "--name", "bfw/r1/b"));
  s.run("live", id);
  let r = s.run("audit", "--repo", s.repo);
  assert.equal(r.code, 1);
  assert.match(r.out + r.err, new RegExp(id));
  s.run("cleanup", "--apply");
  assert.equal(s.run("audit", "--repo", s.repo).code, 0);
  sh(s.repo, "git", "branch", "bfw/r1/orphan");
  r = s.run("audit", "--repo", s.repo);
  assert.equal(r.code, 1);
  assert.match(r.out + r.err, /bfw\/r1\/orphan/);
});

// ---------- CLI ----------

test("O1 help, unknown command and missing --dir", () => {
  const help = spawnSync(process.execPath, [CLI, "--help"], { encoding: "utf8" });
  assert.equal(help.status, 0);
  for (const c of ["plan", "live", "kept", "released", "list", "reconcile", "cleanup", "audit"]) assert.match(help.stdout, new RegExp(c));
  const bad = spawnSync(process.execPath, [CLI, "explode", "--dir", "/tmp/x"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /usage/i);
  const nodir = spawnSync(process.execPath, [CLI, "list"], { encoding: "utf8" });
  assert.equal(nodir.status, 1);
  assert.match(nodir.stderr, /--dir/);
});

test("O2 a write to a closed or full stdout exits non-zero with a message", async () => {
  const s = setUp();
  idOf(s.run("plan", "claude-data", "--path", "/tmp/p"));
  // Node reopens a closed stdout as /dev/null, so a closed pipe is the real case: its reader gone.
  const child = spawn(process.execPath, [CLI, "list", "--json", "--dir", s.dir], { stdio: ["ignore", "pipe", "pipe"] });
  child.stdout!.destroy();
  let err = "";
  child.stderr!.on("data", d => (err += d));
  const code = await new Promise<number | null>(res => child.on("close", c => res(c)));
  assert.notEqual(code, 0);
  assert.notEqual(err, "");
  if (existsSync("/dev/full")) {
    const full = spawnSync("sh", ["-c", `"${process.execPath}" "${CLI}" list --json --dir "${s.dir}" > /dev/full`], { encoding: "utf8" });
    assert.notEqual(full.status, 0);
    assert.notEqual(full.stderr, "");
  }
});

test("C10 a cloud session waits for --include-remote, and a failed archive request is an error", () => {
  const s = setUp();
  const c = idOf(s.run("plan", "cloud-session", "--session", "session_abc"));
  s.run("live", c);
  const dry = s.run("cleanup", "--apply");
  assert.match(dry.out, /session_abc: needs --include-remote/);
  assert.equal(s.calls(), "");
  writeFileSync(join(s.root, "claude"), "#!/bin/sh\necho 'Error: not signed in' >&2\nexit 1\n");
  const bad = s.run("cleanup", "--apply", "--include-remote");
  assert.equal(bad.code, 1);
  assert.match(bad.out, /error.*not signed in/);
  assert.equal(list(s.run).find(x => x.id === c)!.state, "live");
});

test("C11 the audit fails on what cleanup kept until the lead records why", () => {
  const s = setUp();
  sh(s.repo, "git", "branch", "bfw/r1/x");
  sh(s.repo, "git", "checkout", "-q", "bfw/r1/x");
  writeFileSync(join(s.repo, "x.txt"), "x\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "x");
  sh(s.repo, "git", "checkout", "-q", "main");
  const b = idOf(s.run("plan", "branch", "--repo", s.repo, "--name", "bfw/r1/x"));
  s.run("live", b);
  s.run("cleanup", "--apply");
  assert.equal(list(s.run).find(x => x.id === b)!.state, "kept");
  const before = s.run("audit");
  assert.equal(before.code, 1);
  assert.match(before.out, /kept by cleanup \(unmerged\)/);
  assert.equal(s.run("kept", b, "--reason", "the run's result, not merged yet").code, 0);
  assert.equal(s.run("audit").code, 0);
});

test("C12 discard deletes a branch, local or remote, only at the sha the lead judged, and says why", () => {
  const s = setUp();
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  sh(s.repo, "git", "checkout", "-q", "-b", "bfw/r1/main");
  writeFileSync(join(s.repo, "w.txt"), "work\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "work");
  const tip = sh(s.repo, "git", "rev-parse", "HEAD");
  sh(s.repo, "git", "push", "-q", "origin", "bfw/r1/main");
  sh(s.repo, "git", "checkout", "-q", "main");
  const b = idOf(s.run("plan", "branch", "--repo", s.repo, "--name", "bfw/r1/main"));
  const r = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/main"));
  [b, r].forEach(id => s.run("live", id));
  assert.equal(s.run("discard", b, "--sha", tip).code, 1, "a discard needs a reason");
  const wrong = s.run("discard", b, "--sha", "0000000000000000000000000000000000000000", "--reason", "test run");
  assert.equal(wrong.code, 1);
  assert.match(wrong.err, /moved|not at/);
  assert.equal(sh(s.repo, "git", "rev-parse", "bfw/r1/main"), tip, "unchanged");
  assert.equal(s.run("discard", b, "--sha", tip, "--reason", "test run").code, 0);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 1);
  assert.equal(s.run("discard", r, "--sha", tip, "--reason", "test run").code, 0);
  assert.equal(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/main"), "");
  const recs = list(s.run);
  for (const id of [b, r]) {
    const x = recs.find(y => y.id === id)!;
    assert.equal(x.state, "released");
    assert.equal(x.reason, "discarded: test run");
  }
  const pid = idOf(s.run("plan", "pr", "--repo", s.repo, "--number", "3"));
  assert.equal(s.run("discard", pid, "--sha", tip, "--reason", "x").code, 1, "only branches");
});

test("C11 kept needs a real reason, and records that the lead kept it", () => {
  const s = setUp();
  const b = idOf(s.run("plan", "branch", "--repo", s.repo, "--name", "main"));
  s.run("live", b);
  assert.equal(s.run("kept", b, "--reason", "   ").code, 1);
  assert.equal(s.run("kept", b, "--reason", "the user's branch").code, 0);
  assert.equal(list(s.run).find(x => x.id === b)!.kept_by, "lead");
});

function withOrigin(s: ReturnType<typeof setUp>) {
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  sh(s.repo, "git", "checkout", "-q", "-b", "bfw/r1/main");
  writeFileSync(join(s.repo, "w.txt"), "work\n");
  sh(s.repo, "git", "add", "-A");
  sh(s.repo, "git", "commit", "-qm", "work");
  sh(s.repo, "git", "push", "-q", "origin", "bfw/r1/main");
  sh(s.repo, "git", "checkout", "-q", "main");
  return { origin, tip: sh(s.repo, "git", "rev-parse", "bfw/r1/main") };
}

test("C13 discard won't delete a branch a worktree has checked out", () => {
  const s = setUp();
  const { tip } = withOrigin(s);
  const wt = join(s.root, "wt");
  sh(s.repo, "git", "worktree", "add", "-q", wt, "bfw/r1/main");
  const b = idOf(s.run("plan", "branch", "--repo", s.repo, "--name", "bfw/r1/main"));
  s.run("live", b);
  const r = s.run("discard", b, "--sha", tip, "--reason", "test run");
  assert.equal(r.code, 1);
  assert.match(r.err, /checked out/);
  assert.equal(sh(s.repo, "git", "rev-parse", "bfw/r1/main"), tip);
});

test("C14 a remote branch that moves between the check and the delete is not deleted", () => {
  const s = setUp();
  const { origin, tip } = withOrigin(s);
  // a git that, right after the ls-remote check, has someone else push to the branch
  const other = join(s.root, "other");
  sh(s.root, "git", "clone", "-q", "-b", "bfw/r1/main", origin, other);
  sh(other, "git", "config", "user.email", "o@example.invalid");
  sh(other, "git", "config", "user.name", "o");
  const real = sh(s.root, "sh", "-c", "command -v git");
  const racy = join(s.root, "racy-git");
  writeFileSync(racy, `#!/bin/sh\n"${real}" "$@"; code=$?\nif [ "$1" = ls-remote ]; then (cd '${other}' && echo more >> w.txt && "${real}" commit -qam more && "${real}" push -q origin bfw/r1/main) >/dev/null 2>&1; fi\nexit $code\n`);
  chmodSync(racy, 0o755);
  const r = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/main"));
  s.run("live", r);
  const d = spawnSync(process.execPath, [CLI, "discard", r, "--sha", tip, "--reason", "test run", "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: { ...process.env, BFW_GIT: racy } });
  assert.equal(d.status, 1, d.stdout);
  const now = sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/main").split(/\s/)[0];
  assert.ok(now && now !== tip, "the other push survives");
});

test("C15 cleanup leaves the run's result to finish-run, merged or not, here and on origin", () => {
  const s = setUp();
  withOrigin(s);
  sh(s.repo, "git", "merge", "-q", "--ff-only", "bfw/r1/main"); // merged into the checkout's HEAD
  const b = idOf(s.run("plan", "branch", "--repo", s.repo, "--name", "bfw/r1/main", "--result", "yes"));
  const r = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/main", "--result", "yes"));
  [b, r].forEach(id => s.run("live", id));
  const c = s.run("cleanup", "--apply", "--include-remote");
  assert.match(c.out, /finish-run/);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/bfw/r1/main"], { cwd: s.repo }).status, 0);
  assert.notEqual(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/main"), "");
  assert.ok(list(s.run).every(x => x.state === "live"));
});

test("C16 a session that doesn't answer the archive request doesn't hang cleanup", () => {
  const s = setUp();
  const slow = join(s.root, "slow-claude");
  writeFileSync(slow, "#!/bin/sh\nexec sleep 30\n");
  chmodSync(slow, 0o755);
  const id = idOf(s.run("plan", "cloud-session", "--session", "session_abc"));
  s.run("live", id);
  const t0 = Date.now();
  const c = spawnSync(process.execPath, [CLI, "cleanup", "--apply", "--include-remote", "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: { ...process.env, BFW_CLAUDE: slow, BFW_ARCHIVE_TIMEOUT_SEC: "1" } });
  assert.ok(Date.now() - t0 < 15_000, "it gave up");
  assert.notEqual(c.status, 0);
  assert.match(c.stdout + c.stderr, /timed out|didn't answer/);
  assert.equal(list(s.run).find(x => x.id === id)!.state, "live");
});

test("C17 a planned remote branch isn't marked never-created: cleanup can't see origin offline", () => {
  const s = setUp();
  withOrigin(s);
  const r = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/main"));
  const c = s.run("cleanup", "--apply");
  assert.doesNotMatch(c.out, /never created/);
  assert.notEqual(list(s.run).find(x => x.id === r)!.state, "gone");
  assert.notEqual(sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/r1/main"), "");
});

test("C18 a claude that ignores SIGTERM still can't hang cleanup", () => {
  const s = setUp();
  const stubborn = join(s.root, "stubborn-claude");
  writeFileSync(stubborn, "#!/bin/sh\ntrap '' TERM\nsleep 30\n");
  chmodSync(stubborn, 0o755);
  const id = idOf(s.run("plan", "cloud-session", "--session", "session_abc"));
  s.run("live", id);
  const t0 = Date.now();
  const c = spawnSync(process.execPath, [CLI, "cleanup", "--apply", "--include-remote", "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: { ...process.env, BFW_CLAUDE: stubborn, BFW_ARCHIVE_TIMEOUT_SEC: "1" } });
  assert.ok(Date.now() - t0 < 15_000, `it gave up (${Date.now() - t0} ms)`);
  assert.notEqual(c.status, 0);
});

test("C19 a flag given twice is an error, not the last one silently", () => {
  const s = setUp();
  const b = idOf(s.run("plan", "branch", "--repo", s.repo, "--name", "main"));
  const r = s.run("kept", b, "--reason", "one", "--reason", "two");
  assert.equal(r.code, 1);
  assert.match(r.err, /--reason.*twice|twice.*--reason/);
});

test("C20 an asked session holds the audit open until the lead confirms it, and cleanup never asks twice", () => {
  const s = setUp();
  const c = idOf(s.run("plan", "cloud-session", "--session", "session_abc"));
  s.run("live", c);
  assert.equal(s.run("cleanup", "--apply", "--include-remote").code, 0);
  const asks = () => s.calls().split("\n").filter(l => /--cloud session_abc/.test(l)).length;
  assert.equal(asks(), 1);
  assert.equal(s.run("cleanup", "--apply", "--include-remote").code, 0);
  assert.equal(asks(), 1, "a second cleanup doesn't ask again");
  const a = s.run("audit");
  assert.equal(a.code, 1);
  assert.match(a.out, new RegExp(`left: ${c} asked cloud session session_abc`));
  assert.match(a.out, /https:\/\/claude\.ai\/code\/session_abc/);
  assert.match(a.out, new RegExp(`released ${c}`), "it says how to confirm");
  assert.equal(s.run("released", c).code, 0);
  assert.equal(s.run("audit").code, 0);
});

test("C21 an asked session can't go back to live, and a session id must look like one", () => {
  const s = setUp();
  const c = idOf(s.run("plan", "cloud-session", "--session", "session_abc"));
  s.run("live", c);
  s.run("cleanup", "--apply", "--include-remote");
  const back = s.run("live", c);
  assert.equal(back.code, 1);
  assert.match(back.err, /asked/);
  s.run("cleanup", "--apply", "--include-remote");
  assert.equal(s.calls().split("\n").filter(l => /--cloud session_abc/.test(l)).length, 1);
  for (const bad of ["session_x\nleft: fake", "not-a-session", "session_"]) {
    const r = s.run("plan", "cloud-session", "--session", bad);
    assert.equal(r.code, 1, JSON.stringify(bad));
    assert.match(r.err, /session/);
  }
});

test("C22 cleanup asks each session to archive itself, and released takes several ids", () => {
  const s = setUp();
  const ids = ["session_one", "session_two"].map(x => idOf(s.run("plan", "cloud-session", "--session", x)));
  ids.forEach(id => s.run("live", id));
  assert.equal(s.run("cleanup", "--apply", "--include-remote").code, 0);
  const asks = s.calls().split("\n").filter(l => /archive_session/.test(l));
  assert.equal(asks.length, 2, asks.join("\n"));
  for (const x of ["session_one", "session_two"]) assert.ok(asks.some(l => new RegExp(`on this session \\(${x}\\).* --cloud ${x} $`).test(l)), x);
  assert.equal(s.run("released").code, 1, "released needs an id");
  assert.equal(s.run("released", ids[0]!, "nope").code, 1);
  assert.equal(list(s.run).find(x => x.id === ids[0])!.state, "asked", "a bad id releases nothing");
  assert.equal(s.run("released", ...ids).code, 0);
  assert.equal(s.run("audit").code, 0);
});

test("C23 kept takes several ids, all or none; live and discard refuse more than one", () => {
  const s = setUp();
  const [a, b] = ["one", "two"].map(n => idOf(s.run("plan", "branch", "--repo", s.repo, "--name", `bfw/r1/${n}`)));
  for (const id of [a!, b!]) s.run("live", id);
  assert.equal(s.run("kept", a!, "nope", "--reason", "superseded").code, 1);
  assert.equal(list(s.run).find(x => x.id === a)!.state, "live", "a bad id keeps nothing");
  assert.equal(s.run("kept", a!, b!, "--reason", "superseded").code, 0);
  for (const id of [a!, b!]) assert.equal(list(s.run).find(x => x.id === id)!.state, "kept", id);
  const [c, d] = ["three", "four"].map(n => idOf(s.run("plan", "branch", "--repo", s.repo, "--name", `bfw/r1/${n}`)));
  const two = s.run("live", c!, d!);
  assert.equal(two.code, 1);
  assert.match(two.err, /one record/);
  assert.equal(list(s.run).find(x => x.id === c)!.state, "planned");
});

test("C21 a branch the remote won't let cleanup delete is kept for its owner, with one command that deletes them all", () => {
  const s = setUp();
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  const ids = ["a", "b", "c"].map(n => {
    sh(s.repo, "git", "push", "-q", "origin", `main:bfw/r1/${n}`);
    const id = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", `bfw/r1/${n}`));
    s.run("live", id);
    return id;
  });
  const tip = sh(s.repo, "git", "rev-parse", "main");
  const left = () => sh(s.repo, "git", "ls-remote", "origin", "refs/heads/bfw/*").split("\n").filter(Boolean).length;
  // GitHub's answer to a session whose access doesn't cover the branch
  const git403 = join(s.root, "git403");
  writeFileSync(git403, `#!/bin/sh\ncase " $* " in *" push "*) echo "fatal: unable to access 'https://github.com/o/r/': The requested URL returned error: 403" >&2; exit 128;; esac\nexec git "$@"\n`);
  chmodSync(git403, 0o755);
  const at = (bin: string, ...args: string[]) => spawnSync(process.execPath, [CLI, ...args, "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: { ...process.env, BFW_GIT: bin } });
  const c = at(git403, "cleanup", "--apply", "--include-remote", "--id", ids.slice(0, 2).join(","));
  assert.equal(c.status, 0, c.stderr);
  assert.match(c.stdout, /kept\t[^\n]*doesn't allow deleting it from here/);
  const d = at(git403, "discard", ids[2]!, "--sha", tip, "--reason", "test run");
  assert.equal(d.status, 1);
  const audit = s.run("audit");
  assert.equal(audit.code, 0, "left on purpose");
  assert.match(audit.out, /3 branches[\s\S]*nothing left behind/);
  assert.equal(left(), 3);
  // the owner's clone: a branch that moved since stays, the others go
  sh(s.repo, "git", "commit", "-q", "--allow-empty", "-m", "later");
  sh(s.repo, "git", "push", "-q", "origin", "main:bfw/r1/b");
  const clone = join(s.root, "owner");
  sh(s.root, "git", "clone", "-q", origin, clone);
  spawnSync("sh", ["-c", audit.out.split("\n").find(l => l.startsWith("  git push "))!], { cwd: clone });
  assert.equal(left(), 1);
  // the next cleanup sees what is gone, and deletes the rest where it is allowed to
  assert.equal(at("git", "cleanup", "--apply", "--include-remote").status, 0);
  assert.equal(left(), 0);
  const again = s.run("audit");
  assert.equal(again.out, "audit: nothing left behind\n");
});

test("C21 a branch that moved or a lost connection isn't taken for a refusal", () => {
  const s = setUp();
  const origin = join(s.root, "origin.git");
  sh(s.root, "git", "init", "-q", "--bare", origin);
  sh(s.repo, "git", "remote", "add", "origin", origin);
  sh(s.repo, "git", "push", "-q", "origin", "main:bfw/r1/a");
  const id = idOf(s.run("plan", "remote-branch", "--repo", s.repo, "--remote", "origin", "--name", "bfw/r1/a"));
  s.run("live", id);
  const fake = join(s.root, "fakegit");
  for (const say of [" ! [rejected] x (stale info)", " ! [remote rejected] x (cannot lock ref 'x')", "fatal: unable to access 'x': Could not resolve host"]) {
    writeFileSync(fake, `#!/bin/sh\ncase " $* " in *" push "*) echo "${say}" >&2; exit 1;; esac\nexec git "$@"\n`);
    chmodSync(fake, 0o755);
    const c = spawnSync(process.execPath, [CLI, "cleanup", "--apply", "--include-remote", "--dir", s.dir], { cwd: s.repo, encoding: "utf8", env: { ...process.env, BFW_GIT: fake } });
    assert.equal(c.status, 1, say);
    assert.equal(s.run("audit").code, 1, say);
  }
});
