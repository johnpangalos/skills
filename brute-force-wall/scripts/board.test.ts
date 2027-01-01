// The board: `node --test "brute-force-wall/scripts/*.test.ts"`, from the repo root.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const CLI = new URL("./board.ts", import.meta.url).pathname;
const roots: string[] = [];
after(() => roots.forEach(r => rmSync(r, { recursive: true, force: true })));

type Run = { code: number | null; out: string; err: string };

function setUp() {
  const root = mkdtempSync(join(tmpdir(), "bfw-board-"));
  roots.push(root);
  const dir = join(root, ".bfw", "r1");
  const op = (name: string, input?: unknown): Run => {
    const r = spawnSync(process.execPath, [CLI, name, "--dir", dir], { input: input === undefined ? "" : typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const board = () => JSON.parse(op("show").out);
  const ok = (name: string, input?: unknown) => {
    const r = op(name, input);
    assert.equal(r.code, 0, `${name}: ${r.err}`);
    return r;
  };
  return { root, dir, op, ok, board };
}

const task = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: `task ${id}`, files: [`src/${id}/**`], depends_on: [], done_check: "true", backend: "local", model: "haiku", ...extra });

function started(n = 0) {
  const s = setUp();
  s.ok("init", { goal: "g", done: ["d"], out_of_scope: [], budget_usd: 10 });
  return s;
}

function report(body: unknown) {
  return `Done.\n\n\`\`\`bfw-report\n${typeof body === "string" ? body : JSON.stringify(body)}\n\`\`\`\n`;
}

// ---------- B1 ----------

test("B1 init writes the board, refuses a second init, and status prints a table", () => {
  const s = setUp();
  s.ok("init", { goal: "ship it", done: ["tests pass"], out_of_scope: ["docs"] });
  const b = s.board();
  assert.equal(b.run, "r1");
  assert.equal(b.spec.goal, "ship it");
  assert.equal(b.concurrency, 3);
  assert.deepEqual(b.tasks, []);
  assert.equal(b.paused, false);
  assert.equal(s.op("init", { goal: "again", done: [], out_of_scope: [] }).code, 1);
  assert.equal(s.board().spec.goal, "ship it");
  s.ok("add", { tasks: [task("a")] });
  assert.match(s.ok("status").out, /a\s+todo/);
});

// ---------- B2 ----------

test("B2 add validates the whole batch: ids, deps, cycles, files, backend", () => {
  const s = started();
  const bad = [
    { tasks: [task("a"), task("a")] },
    { tasks: [task("A b")] },
    { tasks: [task("../x")] },
    { tasks: [task("a", { depends_on: ["nope"] })] },
    { tasks: [task("a", { depends_on: ["b"] }), task("b", { depends_on: ["a"] })] },
    { tasks: [task("a", { files: [] })] },
    { tasks: [task("a", { backend: "cloud-ish" })] },
    { tasks: [task("a", { done_check: "" })] },
    "not json",
  ];
  for (const input of bad) {
    const r = s.op("add", input);
    assert.equal(r.code, 1, JSON.stringify(input));
    assert.notEqual(r.err, "");
  }
  assert.deepEqual(s.board().tasks, [], "nothing added");
  s.ok("add", { tasks: [task("a"), task("b", { depends_on: ["a"], done_check: `node -e "process.exit(0)"`, title: "x".repeat(20000) })] });
  assert.equal(s.op("add", { tasks: [task("a")] }).code, 1, "an id already on the board");
  const b = s.board();
  assert.deepEqual(b.tasks.map((t: { id: string; state: string }) => [t.id, t.state]), [["a", "todo"], ["b", "todo"]]);
  assert.equal(b.tasks[1].done_check, `node -e "process.exit(0)"`);
});

// ---------- B3 ----------

test("B3 transitions follow the state machine; anything else is refused and changes nothing", () => {
  const s = started();
  s.ok("add", { tasks: [task("a")] });
  assert.equal(s.op("move", { id: "a", to: "merged" }).code, 1);
  assert.equal(s.op("move", { id: "a", to: "review" }).code, 1);
  s.ok("move", { id: "a", to: "running", worker: "123", branch: "bfw/r1/a" });
  assert.equal(s.board().tasks[0].worker, "123");
  s.ok("move", { id: "a", to: "review", verified_sha: "abc1234" });
  s.ok("move", { id: "a", to: "running" }); // the one fix round
  assert.equal(s.board().tasks[0].rounds, 1);
  s.ok("move", { id: "a", to: "review", verified_sha: "def5678" });
  const second = s.op("move", { id: "a", to: "running" });
  assert.equal(second.code, 1, "only one fix round");
  assert.match(second.err, /fix round/);
  s.ok("move", { id: "a", to: "merged" });
  assert.equal(s.op("move", { id: "a", to: "todo" }).code, 1);
  assert.equal(s.op("move", { id: "zz", to: "running" }).code, 1);
  s.ok("add", { tasks: [task("b")] });
  s.ok("move", { id: "b", to: "running" });
  s.ok("move", { id: "b", to: "blocked", reason: "needs a key" });
  assert.equal(s.board().tasks[1].reason, "needs a key");
  s.ok("move", { id: "b", to: "todo" });
});

test("B9 a blocked or failed task can go back to todo for another worker; a todo task can be dropped, with a reason", () => {
  const s = started();
  s.ok("add", { tasks: [task("a"), task("b"), task("c")] });
  s.ok("move", { id: "a", to: "running", worker: "1", branch: "bfw/r1/a" });
  s.ok("move", { id: "a", to: "review", verified_sha: "abc1234" });
  s.ok("move", { id: "a", to: "running" });
  s.ok("move", { id: "a", to: "failed", reason: "crashed" });
  s.ok("move", { id: "a", to: "todo" });
  let a = s.board().tasks[0];
  assert.equal(a.state, "todo");
  assert.equal(a.attempts, 1, "a retry counts");
  assert.equal(a.rounds, 0, "the new worker gets its own fix round");
  assert.equal(a.branch, "bfw/r1/a", "it keeps its branch");
  assert.equal(a.reason, "crashed", "and why the last one stopped, for the next brief");
  for (const k of ["worker", "verified_sha"]) assert.equal(a[k], undefined, k);
  s.ok("move", { id: "a", to: "running", worker: "2" });
  s.ok("move", { id: "a", to: "blocked", reason: "needs b" });
  s.ok("move", { id: "a", to: "todo" });
  a = s.board().tasks[0];
  assert.equal(a.attempts, 2);
  const bare = s.op("move", { id: "b", to: "failed" });
  assert.equal(bare.code, 1, "dropping a task needs the reason");
  assert.match(bare.err, /reason/);
  assert.equal(s.op("move", { id: "b", to: "failed", reason: "  " }).code, 1);
  s.ok("move", { id: "b", to: "failed", reason: "dropped: a is blocked" });
  assert.equal(s.board().tasks[1].state, "failed");
  assert.equal(s.board().tasks[1].reason, "dropped: a is blocked");
  assert.equal(s.op("move", { id: "c", to: "blocked", reason: "x" }).code, 1, "todo goes only to running or failed");
  s.ok("move", { id: "c", to: "running" });
  s.ok("move", { id: "c", to: "review", verified_sha: "abc1234" });
  s.ok("move", { id: "c", to: "merged" });
  assert.equal(s.op("move", { id: "c", to: "todo" }).code, 1, "merged stays merged");
  // a cloud task's branch is on origin, made by its own session: another worker can't take it up
  s.ok("add", { tasks: [task("d", { backend: "cloud" })] });
  s.ok("move", { id: "d", to: "running" });
  s.ok("move", { id: "d", to: "failed", reason: "no report" });
  const cloud = s.op("move", { id: "d", to: "todo" });
  assert.equal(cloud.code, 1);
  assert.match(cloud.err, /cloud/);
});

test("B3 running needs merged deps, no file clash, room under the cap, not paused, budget left", () => {
  const s = started();
  s.ok("add", {
    tasks: [
      task("a", { files: ["src/api/**"] }),
      task("b", { files: ["src/api/users.ts"] }),
      task("c", { files: ["docs/**"], depends_on: ["a"] }),
      task("d", { files: ["lib/d.ts"] }),
      task("e", { files: ["lib/e.ts"] }),
      task("f", { files: ["lib/f.ts"] }),
    ],
  });
  s.ok("move", { id: "a", to: "running" });
  assert.match(s.op("move", { id: "b", to: "running" }).err, /clash/);
  assert.match(s.op("move", { id: "c", to: "running" }).err, /depends on a/);
  s.ok("move", { id: "d", to: "running" });
  s.ok("move", { id: "e", to: "running" });
  assert.match(s.op("move", { id: "f", to: "running" }).err, /3 running/);
  s.ok("move", { id: "e", to: "blocked", reason: "x" });
  s.ok("pause");
  assert.match(s.op("move", { id: "f", to: "running" }).err, /paused/);
  s.ok("resume");
  s.ok("cost", { id: "a", usd: 8 });
  assert.match(s.op("move", { id: "f", to: "running" }).err, /budget/);
  s.ok("budget", { usd: 20 });
  s.ok("move", { id: "f", to: "running" });
});

// ---------- B4 ----------

test("B4 a done report moves the task to review with its verified sha", () => {
  const s = started();
  s.ok("add", { tasks: [task("a")] });
  s.ok("move", { id: "a", to: "running" });
  const early = report({ status: "failed", summary: "first draft" });
  s.ok("report", { id: "a", text: early + report({ status: "done", summary: "added it", verified_sha: "abc1234", checks: ["true: passed"], left_running: [] }) });
  const t = s.board().tasks[0];
  assert.equal(t.state, "review");
  assert.equal(t.verified_sha, "abc1234");
  assert.equal(t.summary, "added it");
});

test("B4 failed, blocked and split reports; split adds the sub-tasks as todo", () => {
  const s = started();
  s.ok("add", { tasks: [task("a"), task("b"), task("c")] });
  for (const id of ["a", "b", "c"]) s.ok("move", { id, to: "running" });
  s.ok("report", { id: "a", text: report({ status: "failed", summary: "tests won't pass", checks: [], left_running: [] }) });
  s.ok("report", { id: "b", text: report({ status: "blocked", summary: "needs an API key", checks: [], left_running: [] }) });
  s.ok("report", {
    id: "c",
    text: report({
      status: "split",
      summary: "too big",
      checks: [],
      left_running: [],
      split: [
        { id: "model", title: "the model", files: ["src/c/model.ts"], done_check: "true", backend: "subagent", model: "opus" },
        { id: "api", title: "the api", files: ["src/c/api.ts"], done_check: "true", depends_on: ["model"] },
      ],
    }),
  });
  const st = Object.fromEntries(s.board().tasks.map((t: { id: string }) => [t.id, t]));
  assert.equal(st.a.state, "failed");
  assert.equal(st.b.state, "blocked");
  assert.equal(st.c.state, "split");
  assert.equal(st["c-model"].state, "todo");
  assert.deepEqual(st["c-api"].depends_on, ["c-model"]);
  assert.equal(st["c-api"].backend, "local", "inherits backend and model");
  assert.equal(st["c-model"].backend, "local", "a sub-task can't pick its own backend");
  assert.equal(st["c-model"].model, "haiku", "or its own model");
});

test("B4 a subagent task that reports done is finished: nothing to merge, no sha needed", () => {
  const s = started();
  s.ok("add", { tasks: [task("map", { backend: "subagent" }), task("next", { depends_on: ["map"] })] });
  s.ok("move", { id: "map", to: "running", worker: "agent-1" });
  s.ok("report", { id: "map", text: report({ status: "done", summary: "mapped the auth code", checks: [], left_running: [] }) });
  assert.equal(s.board().tasks[0].state, "merged");
  assert.deepEqual(JSON.parse(s.ok("next").out), ["next"]);
});

test("B4 no report, a malformed one, or done without a sha fails the task", () => {
  for (const text of ["I did it!", report("{not json"), report({ status: "done", summary: "x", checks: [], left_running: [] }), report({ status: "weird" })]) {
    const s = started();
    s.ok("add", { tasks: [task("a")] });
    s.ok("move", { id: "a", to: "running" });
    s.ok("report", { id: "a", text });
    const t = s.board().tasks[0];
    assert.equal(t.state, "failed", text);
    assert.match(t.reason, /report/);
  }
});

// ---------- B5, B6 ----------

test("B6 next lists what can start now, honouring clashes among themselves and the cap", () => {
  const s = started();
  s.ok("add", {
    tasks: [
      task("a", { files: ["src/**"] }),
      task("b", { files: ["src/x.ts"] }),
      task("c", { files: ["docs/**"], depends_on: ["a"] }),
      task("d", { files: ["lib/**"] }),
      task("e", { files: ["bin/**"] }),
      task("f", { files: ["etc/**"] }),
    ],
  });
  assert.deepEqual(JSON.parse(s.ok("next").out), ["a", "d", "e"]);
  s.ok("pause");
  assert.deepEqual(JSON.parse(s.ok("next").out), []);
});

// ---------- B7 ----------

test("B7 8 concurrent cost calls lose nothing, and each change is one log line", async () => {
  const s = started();
  s.ok("add", { tasks: [task("a")] });
  const before = readFileSync(join(s.dir, "log.jsonl"), "utf8").trim().split("\n").length;
  await Promise.all(
    Array.from({ length: 8 }, () => new Promise<void>((res, rej) => {
      const p = spawn(process.execPath, [CLI, "cost", "--dir", s.dir]);
      p.stdin.end(JSON.stringify({ id: "a", usd: 0.25 }));
      p.on("close", c => (c === 0 ? res() : rej(new Error(`exit ${c}`))));
    })),
  );
  const b = s.board();
  assert.equal(b.tasks[0].cost_usd, 2);
  assert.equal(b.cost_usd, 2);
  const lines = readFileSync(join(s.dir, "log.jsonl"), "utf8").trim().split("\n");
  assert.equal(lines.length, before + 8);
  lines.forEach(l => JSON.parse(l));
  assert.ok(!existsSync(join(s.dir, "board.lock")), "lock released");
});

test("B5 a cost or budget too large to hold is refused and the board stays readable", () => {
  const s = started();
  s.ok("add", { tasks: [task("x")] });
  const before = readFileSync(join(s.dir, "board.json"), "utf8");
  assert.notEqual(s.op("cost", { id: "x", usd: 1e303 }).code, 0);
  assert.notEqual(s.op("budget", { usd: 1e303 }).code, 0);
  assert.equal(readFileSync(join(s.dir, "board.json"), "utf8"), before);
  s.ok("status");
});

test("B2 the id main is refused: the run's integration branch is bfw/<run>/main", () => {
  const s = started();
  assert.notEqual(s.op("add", { tasks: [task("main")] }).code, 0);
});

test("B3 worker sets the worker of a running task, and only of a running one", () => {
  const s = started();
  s.ok("add", { tasks: [task("a")] });
  assert.notEqual(s.op("worker", { id: "a", worker: "123" }).code, 0);
  s.ok("move", { id: "a", to: "running" });
  s.ok("worker", { id: "a", worker: "123" });
  assert.equal(s.board().tasks[0].worker, "123");
});

test("C1 a cloud task is accepted, its done needs a sha, and its split sub-tasks stay cloud", () => {
  const s = started();
  s.ok("add", { tasks: [task("c", { backend: "cloud", model: "sonnet" }), task("d", { backend: "cloud", model: "sonnet" })] });
  s.ok("move", { id: "c", to: "running" });
  s.ok("report", { id: "c", text: report({ status: "done", summary: "s", checks: [], left_running: [] }) });
  assert.equal(s.board().tasks[0].state, "failed", "done without a sha");
  s.ok("move", { id: "d", to: "running" });
  s.ok("report", { id: "d", text: report({ status: "split", summary: "s", checks: [], left_running: [], split: [{ id: "x", title: "x", files: ["d/x"], done_check: "true" }] }) });
  assert.equal(s.board().tasks.find((x: { id: string }) => x.id === "d-x").backend, "cloud");
});

test("B7 unknown op, missing --dir, and help", () => {
  const s = setUp();
  assert.equal(s.op("frobnicate").code, 1);
  const r = spawnSync(process.execPath, [CLI, "show"], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(spawnSync(process.execPath, [CLI, "--help"], { encoding: "utf8" }).stdout, /move/);
});

test("B20 cost takes kind review, counted apart for workers and reviewers; another kind is refused", () => {
  const s = started();
  s.ok("add", { tasks: [task("a")] });
  s.ok("cost", { id: "a", usd: 0.3 });
  s.ok("cost", { id: "a", usd: 0.1, kind: "review" });
  const b = s.board();
  assert.equal(b.cost_usd, 0.4);
  assert.equal(b.review_usd, 0.1);
  assert.equal(b.tasks[0].cost_usd, 0.4);
  assert.equal(b.tasks[0].review_usd, 0.1);
  assert.equal(s.op("cost", { id: "a", usd: 0.1, kind: "lead" }).code, 1);
  assert.equal(s.board().cost_usd, 0.4);
  assert.match(s.ok("status").out, /^run r1: \$0\.40 \(workers \$0\.30, reviewers \$0\.10\) of \$10/);
});

test("B21 status shows each task's review cost on its row", () => {
  const s = started();
  s.ok("add", { tasks: [task("a"), task("b")] });
  s.ok("cost", { id: "a", usd: 0.3 });
  s.ok("cost", { id: "a", usd: 0.1, kind: "review" });
  const rows = s.ok("status").out.split("\n");
  assert.match(rows.find(l => l.startsWith("a "))!, /\$ {2}0\.40 \(review \$0\.10\)/);
  assert.doesNotMatch(rows.find(l => l.startsWith("b "))!, /review/);
});

const mergedTask = (s: ReturnType<typeof setUp>, id: string) => {
  s.ok("move", { id, to: "running" });
  s.ok("move", { id, to: "review", verified_sha: "abcdef1" });
  s.ok("move", { id, to: "merged" });
};

test("B22 a task's brief is kept with it, and edit can change it", () => {
  const s = started();
  s.ok("add", { tasks: [task("a", { brief: "Change x in y; keep z." }), task("b")] });
  assert.equal(s.board().tasks[0].brief, "Change x in y; keep z.");
  assert.equal(s.board().tasks[1].brief, undefined);
  assert.equal(s.op("add", { tasks: [task("c", { brief: 3 })] }).code, 1);
  s.ok("edit", { id: "b", brief: "Now with a brief." });
  assert.equal(s.board().tasks[1].brief, "Now with a brief.");
});

test("B23 revert marks a merged task reverted: status says so, and a task that depends on it can't start", () => {
  const s = started();
  s.ok("add", { tasks: [task("a"), task("b", { depends_on: ["a"] }), task("c")] });
  assert.match(s.op("revert", { id: "a", reason: "slower" }).err, /a is todo; only a merged task is reverted/);
  mergedTask(s, "a");
  assert.equal(s.op("revert", { id: "a" }).code, 1, "the reason is required");
  s.ok("revert", { id: "a", reason: "measured 3% slower" });
  assert.equal(s.board().tasks[0].reverted, "measured 3% slower");
  assert.match(s.op("revert", { id: "a", reason: "again" }).err, /reverted already/);
  assert.match(s.ok("status").out, /^a\s+reverted .*\(reverted: measured 3% slower\)/m);
  assert.deepEqual(JSON.parse(s.ok("next").out), ["c"]);
  assert.match(s.op("move", { id: "b", to: "running" }).err, /depends on a \(reverted\)/);
});

test("B23 revert refuses a task that a running or merged task builds on", () => {
  const s = started();
  s.ok("add", { tasks: [task("a"), task("b", { depends_on: ["a"] })] });
  mergedTask(s, "a");
  s.ok("move", { id: "b", to: "running" });
  assert.match(s.op("revert", { id: "a", reason: "x" }).err, /b builds on a/);
  s.ok("move", { id: "b", to: "review", verified_sha: "abcdef1" });
  s.ok("move", { id: "b", to: "merged" });
  assert.match(s.op("revert", { id: "a", reason: "x" }).err, /b builds on a/);
  s.ok("revert", { id: "b", reason: "x" });
  s.ok("revert", { id: "a", reason: "y" });
});

test("B24 lead records the lead's own spend and budget, which status shows apart from the board's", () => {
  const s = setUp();
  s.ok("init", { goal: "g", done: ["d"], out_of_scope: [], budget_usd: 5, lead_budget_usd: 10 });
  assert.match(s.ok("status").out, /^run r1: \$0\.00 of \$5\nlead: ~\$0\.00 of \$10\n/);
  assert.match(s.ok("lead", { usd: 4.5 }).out, /lead: ~\$4\.5 of \$10\n/);
  assert.match(s.ok("lead", { usd: 6 }).out, /~\$6 of \$10\n/, "an estimate replaces the last");
  assert.match(s.ok("lead", { usd: 10.2 }).out, /past the lead's budget: ask the user/);
  s.ok("lead", { usd: 10.2, budget_usd: 20 });
  assert.match(s.ok("status").out, /lead: ~\$10\.20 of \$20/);
  assert.equal(s.op("lead", { usd: -1 }).code, 1);
});

test("B24 status has no lead line when no lead budget or spend was given", () => {
  const s = started();
  assert.doesNotMatch(s.ok("status").out, /lead:/);
});

test("B25 init notes a split that gives the board more than the lead, or no lead share at all", () => {
  const spec = { goal: "g", done: ["d"], out_of_scope: [] };
  const flipped = setUp().ok("init", { ...spec, budget_usd: 70, lead_budget_usd: 10 }).out;
  assert.match(flipped, /the board's budget \(\$70\) is more than the lead's \(\$10\)/);
  assert.match(setUp().ok("init", { ...spec, budget_usd: 10 }).out, /no lead_budget_usd/);
  assert.equal(setUp().ok("init", { ...spec, budget_usd: 10, lead_budget_usd: 70 }).out, "run r1 started\n");
  assert.equal(setUp().ok("init", spec).out, "run r1 started\n", "no budgets, nothing to note");
});

test("B26 a runner task: its backend is accepted, the id runners is taken, and a stopped one isn't retried on its branch", () => {
  const s = started();
  const t = (id: string) => ({ id, title: id, files: [`${id}/**`], depends_on: [], done_check: "true", backend: "runner", model: "haiku" });
  s.ok("add", { tasks: [t("a")] });
  assert.equal(s.board().tasks[0].backend, "runner");
  assert.match(s.op("add", { tasks: [t("runners")] }).err, /task id runners is taken/);
  s.ok("move", { id: "a", to: "running", worker: "runner:r1" });
  s.ok("move", { id: "a", to: "blocked", reason: "stopped" });
  assert.match(s.op("move", { id: "a", to: "todo" }).err, /a runner task/);
});

// ---------- what a cloud run found ----------

test("B25 ops with no input don't wait on a stdin that stays open", async () => {
  const s = started();
  for (const name of ["status", "next", "show", "pause", "resume"]) {
    const p = spawn(process.execPath, [CLI, name, "--dir", s.dir], { stdio: ["pipe", "ignore", "ignore"] });
    const code = await new Promise(done => {
      const late = setTimeout(() => p.kill("SIGKILL"), 20_000);
      p.on("close", c => (clearTimeout(late), done(c)));
    });
    assert.equal(code, 0, name);
  }
});

test("B26 edit changes a task's files, and says when they clash with a task at work", () => {
  const s = started();
  s.ok("add", { tasks: [task("a"), task("b")] });
  s.ok("move", { id: "a", to: "running" });
  assert.equal(s.op("edit", { id: "b", files: [] }).code, 1);
  assert.match(s.ok("edit", { id: "b", files: ["src/b/**", "src/a/x.ts"] }).out, /clash with a/);
  assert.match(s.op("move", { id: "b", to: "running" }).err, /clash with a/);
  assert.equal(s.op("edit", { id: "a", files: ["x"] }).code, 1, "not while it runs");
});

test("B27 may_overlap lets two tasks run beside each other though their files clash, whichever names the other", () => {
  const s = started();
  const big = { files: ["src/big.ts"] };
  assert.equal(s.op("add", { tasks: [task("a", { ...big, may_overlap: ["nope"] })] }).code, 1);
  s.ok("add", { tasks: [task("a", big), task("b", { ...big, may_overlap: ["a"] }), task("c", big)] });
  s.ok("move", { id: "a", to: "running" });
  assert.deepEqual(JSON.parse(s.ok("next").out), ["b"]);
  s.ok("edit", { id: "b", may_overlap: [] });
  assert.deepEqual(JSON.parse(s.ok("next").out), []);
  s.ok("edit", { id: "b", may_overlap: ["a"] });
  s.ok("move", { id: "b", to: "running" });
});

test("B28 only a cloud task goes on after it was blocked, and it waits as a new one would", () => {
  const s = started();
  s.ok("add", { tasks: [task("a"), task("c", { backend: "cloud" })] });
  for (const id of ["a", "c"]) {
    s.ok("move", { id, to: "running" });
    s.ok("move", { id, to: "blocked", reason: "needs: x" });
  }
  assert.match(s.op("move", { id: "a", to: "running" }).err, /retry/);
  s.ok("pause");
  assert.match(s.op("move", { id: "c", to: "running" }).err, /paused/);
  s.ok("resume");
  s.ok("move", { id: "c", to: "running" });
});

test("B29 a run with a focus needs a stop and a budget, and status shows both", () => {
  const { op } = setUp();
  const base = { goal: "faster", focus: "what a person notices" };
  assert.match(op("init", { ...base, budget_usd: 5 }).err, /needs stop/);
  assert.match(op("init", { ...base, stop: "tonight" }).err, /needs stop[^\n]* and budget_usd/);
  assert.equal(op("init", { ...base, stop: "tonight", budget_usd: 5 }).code, 0);
  assert.match(op("status", {}).out, /focus: what a person notices\nstops: tonight\n/);
  op("add", { tasks: [{ id: "a", title: "a", files: ["a/**"], depends_on: [], done_check: "true", backend: "local", model: "sonnet" }] });
  assert.match(op("offered", { ids: ["a"], branch: "x" }).err, /a is todo; only a merged task/);
  assert.match(op("synced", { sha: "main" }).err, /commit sha/);
});
