// brute-force-wall's board: the run's spec and tasks, in .bfw/<run>/board.json. The lead changes
// it only through this file (directly, or through the mod's bfw_board tool), so every change is
// checked against the task state machine and made atomically.
//
//   node board.ts <op> --dir .bfw/<run>      the op's input is JSON on stdin
//
// Ops: init, add, edit, move, revert, offered, synced, report, cost, lead, pause, resume, budget, next, show, status. Each change takes
// a lock, writes the board to a temp file and renames it over the old one, then appends one line
// to log.jsonl. A refused op changes nothing and exits 1 with the reason on stderr.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync, writeSync } from "node:fs";
import { basename, join, resolve } from "node:path";

export type Backend = "local" | "cloud" | "runner" | "subagent";
export type State = "todo" | "running" | "review" | "merged" | "failed" | "split" | "blocked";
export type Task = {
  id: string;
  title: string;
  brief?: string; // what the worker is to do, in full: the title is only its name
  files: string[];
  depends_on: string[];
  done_check: string;
  backend: Backend;
  model: string;
  budget_usd?: number;
  state: State;
  rounds: number;
  attempts?: number; // times it went back to todo for a fresh worker (the driver's retry)
  cost_usd: number; // all of it, its reviews' included
  review_usd?: number; // what its reviews cost, of cost_usd
  cost_due?: boolean; // a cloud task whose session worked since its cost was last read: no new cloud task starts meanwhile
  cost_unknown?: boolean; // the lead can't read its session's cost, and said so
  may_overlap?: string[]; // tasks it may run beside though their files clash: the lead's call
  parent?: string;
  worker?: string;
  started_at?: string; // when it last went to running: a start that dies before its worker is found by it
  branch?: string;
  verified_sha?: string;
  summary?: string;
  reason?: string;
  note?: string; // the lead's note for the next worker, set by the driver's retry
  blocked_at?: "merge"; // blocked by merge's own checks, after review passed: merge may try again
  checks?: string[];
  left_running?: string[];
  reverted?: string; // merged, then taken back out of the integration branch: why (driver revert)
  offered?: string; // the branch that offers it for merging while the run goes on (driver offer)
};
export type Board = {
  run: string;
  // focus: what an open-ended run goes for and how to rank it, in every brief; stop: when it ends
  spec: { goal: string; done: string[]; out_of_scope: string[]; focus?: string; stop?: string };
  budget_usd?: number;
  install?: string; // run in each new worktree before its worker, and before each merge's check
  merge_check?: string; // run on each merge's result, besides the tasks' own checks
  base?: string; // the commit the run started from
  synced?: string; // the main branch's commit the run last brought in (driver sync)
  concurrency: number;
  paused: boolean;
  cost_usd: number;
  review_usd?: number; // what reviews cost, of cost_usd
  lead_budget_usd?: number; // what the lead may spend itself, apart from the board's budget
  lead_usd?: number; // what the lead has spent, as it last recorded it
  tasks: Task[];
};

export class Fail extends Error {}

// The files that judge a task's work, which a worker never changes: the same list the mod's guard
// keeps Edit and Write off (hooks/guard.ts; a test holds the two together). macOS disks ignore
// case, so the match does too.
export const JUDGED = /^(tests\/acceptance(\/|$)|REVIEW\.md$|scripts\/check\.sh$|\.claude\/hooks(\/|$)|\.claude\/settings[^/]*\.json$)/i;

const BACKENDS = new Set(["local", "cloud", "runner", "subagent"]);
const MOVES: Record<State, State[]> = {
  todo: ["running", "failed"],
  running: ["review", "failed", "split", "blocked"],
  review: ["running", "merged", "failed", "blocked"],
  // merged from blocked or failed: the lead did the work itself (driver resolve)
  // blocked again: a blocked task's merge, tried again by the lead, failed again
  // running again: a cloud task whose session goes on (the lead answered it, or it reported again)
  blocked: ["todo", "merged", "blocked", "running"],
  merged: [],
  failed: ["todo", "merged"],
  split: [],
};
const ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const SHA = /^[0-9a-f]{7,40}$/;
const REPORT = /```bfw-report[ \t]*\r?\n([\s\S]*?)\r?\n```/g;
// The lead's share of a run is expected to be the larger one: workers and reviewers mostly run on
// Haiku and cost cents a task, while the lead's planning, measuring and fixing run on its own model.
// A split the other way is usually a mistake, so init says so (it doesn't refuse: the user may
// have chosen it).
function splitNote(board: Board): string {
  if (board.budget_usd === undefined) return "";
  if (board.lead_budget_usd === undefined) return `note: no lead_budget_usd. The lead usually costs more than the board ($${board.budget_usd}): ask the user for its share\n`;
  if (board.lead_budget_usd >= board.budget_usd) return "";
  return `note: the board's budget ($${board.budget_usd}) is more than the lead's ($${board.lead_budget_usd}). The lead usually costs most of a run (Haiku workers cost cents a task): split it the other way unless the user chose this\n`;
}

const PAUSE_AT = 0.8; // dispatch stops once this share of the run's budget is spent

const USAGE = `usage: node board.ts <op> --dir <.bfw/run>   (input: JSON on stdin)
  init    {goal, done[], out_of_scope[], focus?, stop?, budget_usd?, lead_budget_usd?, concurrency?, install?, merge_check?, base?}
          (focus: what an open-ended run goes for, in every worker's brief; it needs stop, when
          the run ends, and budget_usd)
  add     {tasks: [{id, title, brief?, files[], depends_on[], done_check, backend: local|cloud|runner|subagent, model, budget_usd?, may_overlap?}]}
          (title names the task; brief says in full what to do, and reaches the worker and reviewer)
  edit    {id, done_check?, depends_on?, brief?, files?, may_overlap?}   a todo, blocked or failed
          task's check, dependencies, brief or files; may_overlap names tasks it may run beside
          though their files clash
  move    {id, to, worker?, branch?, verified_sha?, reason?, note?}   todo → running → review → merged;
          running → failed | split | blocked; review → running (one fix round) | failed | blocked;
          blocked | failed → todo (another worker, on the same branch; not a cloud or runner task, and
          model may change) | merged (the lead did the work itself); todo → failed (dropped,
          with the reason) | review (its reviewer was cut off before a verdict; the driver's rereview)
  worker  {id, worker}     record the pid of a running task's worker (the driver claims the task
                           with move first, then starts the worker)
  report  {id, text}       read a worker's \`\`\`bfw-report block and move the task by it
                           (a subagent task's done needs no sha and finishes it: nothing to merge)
  cost    {id, usd, kind?} add to the task's and the run's cost; kind "review" counts it as a
                           review's too, so status splits workers from reviewers
  cost    {id, total_usd}  a cloud task's session: all it has cost so far (it replaces the last
                           figure); total_usd null when it can't be read
  revert  {id, reason}     a merged task whose change the lead took back out (the driver's revert
                           does the git side first): its dependents can't start, and status and
                           SUMMARY.md say it was reverted and why
  offered {ids[], branch}  merged tasks the driver's offer put on a branch of their own
  synced  {sha}            the main branch's commit the driver's sync brought in
  lead    {usd, budget_usd?}   the lead's own spend so far (it replaces the last figure),
                           and its budget if given: status shows them beside the board's
  pause | resume | budget {usd}
  next                     the todo tasks that can start now
  show                     the board as JSON
  status                   the board as a table
pause, resume, next, show and status take no input, and don't read stdin.`;

const NO_INPUT = new Set(["pause", "resume", "next", "show", "status"]);

// ---------- the ops ----------

type Op = (b: Board | undefined, input: Record<string, unknown>, dir: string) => { board?: Board; out: string };

const OPS: Record<string, Op> = {
  init(b, input, dir) {
    if (b !== undefined) throw new Fail(`${dir} already has a board`);
    const goal = str(input.goal, "goal");
    const board: Board = {
      run: basename(dir),
      spec: { goal, done: strs(input.done ?? [], "done"), out_of_scope: strs(input.out_of_scope ?? [], "out_of_scope") },
      concurrency: input.concurrency === undefined ? 3 : posInt(input.concurrency, "concurrency"),
      paused: false,
      cost_usd: 0,
      tasks: [],
    };
    if (input.focus !== undefined) board.spec.focus = str(input.focus, "focus");
    if (input.stop !== undefined) board.spec.stop = str(input.stop, "stop");
    if (input.budget_usd !== undefined) board.budget_usd = money(input.budget_usd, "budget_usd");
    // open-ended work has no end of its own: the user agrees to one before it starts
    if (board.spec.focus !== undefined && (board.spec.stop === undefined || board.budget_usd === undefined)) throw new Fail("a run with a focus needs stop (when it ends: a time, or a search that finds nothing worth fixing) and budget_usd");
    if (input.lead_budget_usd !== undefined) board.lead_budget_usd = money(input.lead_budget_usd, "lead_budget_usd");
    if (input.install !== undefined) board.install = str(input.install, "install");
    if (input.merge_check !== undefined) board.merge_check = str(input.merge_check, "merge_check");
    if (input.base !== undefined) {
      if (typeof input.base !== "string" || !SHA.test(input.base)) throw new Fail("base must be a commit sha");
      board.base = input.base;
    }
    return { board, out: `run ${board.run} started\n${splitNote(board)}` };
  },

  add(b, input) {
    const board = need(b);
    const raw = input.tasks;
    if (!Array.isArray(raw) || raw.length === 0) throw new Fail("add needs tasks: a non-empty list");
    const added = raw.map(t => newTask(t, ""));
    addTasks(board, added);
    return { board, out: `added ${added.map(t => t.id).join(", ")}\n` };
  },

  move(b, input) {
    const board = need(b);
    const t = find(board, input.id);
    const to = str(input.to, "to") as State;
    move(board, t, to, input);
    return { board, out: `${t.id}: ${t.state}\n` };
  },

  edit(b, input) {
    const board = need(b);
    const t = find(board, input.id);
    if (!["todo", "blocked", "failed"].includes(t.state)) throw new Fail(`${t.id} is ${t.state}; only a todo, blocked or failed task is edited`);
    if (input.done_check === undefined && input.depends_on === undefined && input.brief === undefined && input.files === undefined && input.may_overlap === undefined) throw new Fail("edit needs done_check, depends_on, brief, files or may_overlap");
    const check = input.done_check === undefined ? t.done_check : str(input.done_check, "done_check");
    const deps = input.depends_on === undefined ? t.depends_on : [...new Set(strs(input.depends_on, "depends_on"))];
    for (const d of deps) {
      if (d === t.id) throw new Fail(`${t.id} can't depend on itself`);
      if (!board.tasks.some(x => x.id === d)) throw new Fail(`${t.id} depends on ${d}, which isn't on the board`);
    }
    const files = input.files === undefined ? t.files : strs(input.files, "files");
    if (files.length === 0) throw new Fail(`${t.id}: files can't be empty`);
    const overlap = input.may_overlap === undefined ? t.may_overlap : [...new Set(strs(input.may_overlap, "may_overlap"))];
    knownOverlaps(board.tasks, t.id, overlap ?? []);
    noCycles(board.tasks.map(x => (x.id === t.id ? { ...x, depends_on: deps } : x)), [t.id]);
    t.done_check = check;
    t.depends_on = deps;
    t.files = files;
    if (overlap === undefined || overlap.length === 0) delete t.may_overlap;
    else t.may_overlap = overlap;
    if (input.brief !== undefined) t.brief = str(input.brief, "brief");
    const clashes = clashing(board, t);
    return {
      board,
      out:
        `${t.id}: done check ${JSON.stringify(t.done_check)}, depends on ${t.depends_on.join(", ") || "nothing"}, files ${t.files.join(", ")}\n` +
        (clashes.length > 0 ? `its files clash with ${clashes.join(", ")}, at work now: it waits for ${clashes.length > 1 ? "them" : "it"} unless may_overlap allows it\n` : ""),
    };
  },

  worker(b, input) {
    const board = need(b);
    const t = find(board, input.id);
    if (t.state !== "running") throw new Fail(`${t.id} is ${t.state}; only a running task has a worker`);
    t.worker = str(input.worker, "worker");
    return { board, out: `${t.id}: worker ${t.worker}\n` };
  },

  report(b, input) {
    const board = need(b);
    const t = find(board, input.id);
    if (t.state !== "running") throw new Fail(`${t.id} is ${t.state}; only a running task reports`);
    const text = typeof input.text === "string" ? input.text : "";
    let rep: Record<string, unknown>;
    try {
      rep = parseReport(text, t.backend !== "subagent");
    } catch (err) {
      move(board, t, "failed", { reason: `no valid report: ${(err as Error).message}` });
      return { board, out: `${t.id}: failed (${t.reason})\n` };
    }
    t.summary = rep.summary as string;
    t.checks = rep.checks as string[];
    t.left_running = rep.left_running as string[];
    if (rep.status === "done" && t.backend === "subagent") {
      // A subagent task reads and reports; it has no branch, so done is finished.
      t.state = "merged";
      delete t.reason;
    } else if (rep.status === "done") move(board, t, "review", { verified_sha: rep.verified_sha });
    else if (rep.status === "split") {
      try {
        const subs = (rep.split as unknown[]).map(s => newTask({ ...(s as object), backend: t.backend, model: t.model }, t.id));
        addTasks(board, subs);
        move(board, t, "split", {});
      } catch (err) {
        move(board, t, "failed", { reason: `no valid report: bad split: ${(err as Error).message}` });
      }
    } else move(board, t, rep.status as State, { reason: t.summary });
    return { board, out: `${t.id}: ${t.state}\n` };
  },

  cost(b, input) {
    const board = need(b);
    const t = find(board, input.id);
    if ("total_usd" in input) {
      if (t.backend !== "cloud") throw new Fail(`${t.id} is a ${t.backend} task: only a cloud task's cost is a session's total`);
      if (input.total_usd === null) {
        delete t.cost_due;
        t.cost_unknown = true;
        return { board, out: `${t.id}: cost not known, so the budget stop can't count it\n` };
      }
      const total = round(money(input.total_usd, "total_usd") + (t.review_usd ?? 0));
      delete t.cost_due;
      delete t.cost_unknown;
      board.cost_usd = round(board.cost_usd - t.cost_usd + total);
      t.cost_usd = total;
      return { board, out: `${t.id}: $${t.cost_usd}; run: $${board.cost_usd}${overBudget(board) ? ` of $${board.budget_usd}: nothing new starts unless the user raises the budget` : ""}\n` };
    }
    const usd = money(input.usd, "usd");
    if (input.kind !== undefined && input.kind !== "review") throw new Fail(`kind must be "review", or left out for a worker's cost`);
    t.cost_usd = round(t.cost_usd + usd);
    board.cost_usd = round(board.cost_usd + usd);
    if (input.kind === "review") {
      t.review_usd = round((t.review_usd ?? 0) + usd);
      board.review_usd = round((board.review_usd ?? 0) + usd);
    }
    return { board, out: `${t.id}: $${t.cost_usd}; run: $${board.cost_usd}\n` };
  },

  revert(b, input) {
    const board = need(b);
    const t = find(board, input.id);
    const why = revertProblem(board, t);
    if (why !== undefined) throw new Fail(why);
    t.reverted = str(input.reason, "reason");
    return { board, out: `${t.id}: reverted\n` };
  },

  offered(b, input) {
    const board = need(b);
    const branch = str(input.branch, "branch");
    const ts = strs(input.ids, "ids").map(id => find(board, id));
    for (const t of ts) if (t.state !== "merged" || t.reverted !== undefined) throw new Fail(`${t.id} is ${t.reverted === undefined ? t.state : "reverted"}; only a merged task is offered`);
    for (const t of ts) t.offered = branch;
    return { board, out: `offered on ${branch}: ${ts.map(t => t.id).join(", ")}\n` };
  },

  synced(b, input) {
    const board = need(b);
    if (typeof input.sha !== "string" || !SHA.test(input.sha)) throw new Fail("sha must be a commit sha");
    board.synced = input.sha;
    return { board, out: `synced with ${input.sha.slice(0, 12)}\n` };
  },

  lead(b, input) {
    const board = need(b);
    board.lead_usd = money(input.usd, "usd");
    if (input.budget_usd !== undefined) board.lead_budget_usd = money(input.budget_usd, "budget_usd");
    const over = board.lead_budget_usd !== undefined && board.lead_usd >= board.lead_budget_usd;
    return { board, out: `lead: ~$${board.lead_usd}${board.lead_budget_usd === undefined ? "" : ` of $${board.lead_budget_usd}`}${over ? " (at or past the lead's budget: ask the user before spending more)" : ""}\n` };
  },

  pause(b) {
    const board = need(b);
    board.paused = true;
    return { board, out: "paused: nothing new starts\n" };
  },

  resume(b) {
    const board = need(b);
    board.paused = false;
    return { board, out: "resumed\n" };
  },

  budget(b, input) {
    const board = need(b);
    board.budget_usd = money(input.usd, "usd");
    return { board, out: `budget: $${board.budget_usd}\n` };
  },

  next(b) {
    const board = need(b);
    const chosen: string[] = [];
    const trial: Board = { ...board, tasks: board.tasks.map(t => ({ ...t })) };
    for (const t of trial.tasks) {
      if (t.state !== "todo" || whyNot(trial, t) !== undefined) continue;
      t.state = "running";
      chosen.push(t.id);
    }
    return { out: `${JSON.stringify(chosen)}\n` };
  },

  show(b) {
    return { out: `${JSON.stringify(need(b), null, 2)}\n` };
  },

  status(b) {
    const board = need(b);
    const rows = board.tasks.map(t => `${t.id.padEnd(16)} ${(t.reverted === undefined ? t.state : "reverted").padEnd(8)} ${t.backend.padEnd(9)} r${t.rounds} $${t.cost_usd.toFixed(2).padStart(6)}${t.review_usd === undefined ? "" : ` (review $${t.review_usd.toFixed(2)})`}${t.cost_unknown ? " (cost not known)" : t.cost_due ? " (cost not read yet)" : ""}  ${t.title.slice(0, 60)}${t.reason ? `  (${t.reason.slice(0, 80)})` : ""}${t.reverted === undefined ? "" : `  (reverted: ${t.reverted.slice(0, 80)})`}${t.offered === undefined ? "" : `  (offered: ${t.offered})`}`);
    const budget = board.budget_usd === undefined ? "no budget" : `of $${board.budget_usd}`;
    const split = board.review_usd === undefined ? "" : ` (workers $${(board.cost_usd - board.review_usd).toFixed(2)}, reviewers $${board.review_usd.toFixed(2)})`;
    const lead = board.lead_usd === undefined && board.lead_budget_usd === undefined ? "" : `lead: ~$${(board.lead_usd ?? 0).toFixed(2)}${board.lead_budget_usd === undefined ? "" : ` of $${board.lead_budget_usd}`}\n`;
    const focus = board.spec.focus === undefined ? "" : `focus: ${board.spec.focus}\nstops: ${board.spec.stop}\n`;
    return { out: `run ${board.run}: $${board.cost_usd.toFixed(2)}${split} ${budget}${board.paused ? ", paused" : ""}\n${lead}${focus}${rows.join("\n")}\n` };
  },
};

// ---------- rules ----------

function move(board: Board, t: Task, to: State, input: Record<string, unknown>): void {
  // a review cut off before its verdict (run was stopped) is run again on the same commit
  const cutOff = t.state === "blocked" && to === "review" && (t.reason ?? "").startsWith("review: the reviewer exited without a verdict") && input.verified_sha === t.verified_sha;
  if (!cutOff && !MOVES[t.state]?.includes(to)) throw new Fail(`${t.id} can't go from ${t.state} to ${to}`);
  if (to === "running" && t.state === "blocked" && t.backend !== "cloud") throw new Fail(`${t.id} is a ${t.backend} task: only a cloud task's session goes on after it was blocked; retry it instead`);
  // a session that reported again by itself has done the work already: nothing to hold back
  if (to === "running" && (t.state === "todo" || (t.state === "blocked" && input.reported !== true))) {
    const why = whyNot(board, t);
    if (why !== undefined) throw new Fail(`${t.id} can't start: ${why}`);
  }
  if (to === "running" && t.state === "review") {
    if (t.rounds >= 1) throw new Fail(`${t.id} already had its fix round; a fresh gate or blocked comes next`);
    t.rounds += 1;
  }
  if (to === "failed" && t.state === "todo" && (typeof input.reason !== "string" || input.reason.trim() === "")) throw new Fail(`${t.id}: dropping a task that never ran needs the reason`);
  if (to === "todo" && (t.backend === "cloud" || t.backend === "runner")) throw new Fail(`${t.id} is a ${t.backend} task: its branch is on origin, made on another machine, so another worker can't take it up; add a new task instead`);
  if (to === "todo") {
    // another worker, on the same branch: it gets its own fix round, and the reason the last one
    // stopped stays for its brief
    t.attempts = (t.attempts ?? 0) + 1;
    t.rounds = 0;
    for (const k of ["worker", "verified_sha", "summary", "checks", "left_running", "note"] as const) delete t[k];
  }
  if (to === "review") {
    if (typeof input.verified_sha !== "string" || !SHA.test(input.verified_sha)) throw new Fail(`${t.id}: review needs the verified_sha the worker checked`);
  }
  // model: a retried task's next worker may run on another (the lead's call, after a Haiku
  // worker found the task too big); summary: what the lead did, for a task it resolved
  // note: the lead's word to a retried task's next worker
  for (const k of ["worker", "branch", "verified_sha", "reason", "model", "summary", "note"] as const) {
    if (input[k] !== undefined) t[k] = str(input[k], k);
  }
  if (to === "running" || to === "review" || to === "merged") delete t.reason;
  // only merge's own block says so; any other move forgets it
  delete t.blocked_at;
  if (to === "blocked" && input.blocked_at === "merge") t.blocked_at = "merge";
  if (to === "running") {
    t.started_at = new Date().toISOString();
    if (input.worker === undefined) delete t.worker; // a fix round's worker is a new one
  }
  // its session worked, so the figure on the board is older than that, or missing
  if (t.backend === "cloud" && t.worker !== undefined && t.state === "running" && to !== "running") {
    t.cost_due = true;
    delete t.cost_unknown;
  }
  t.state = to;
}

function overBudget(board: Board): boolean {
  return board.budget_usd !== undefined && board.cost_usd >= board.budget_usd * PAUSE_AT;
}

// The tasks at work whose files clash with t's, except those the lead lets it overlap.
function clashing(board: Board, t: Task): string[] {
  return board.tasks
    .filter(o => o.id !== t.id && (o.state === "running" || o.state === "review") && !t.may_overlap?.includes(o.id) && !o.may_overlap?.includes(t.id) && clash(t.files, o.files))
    .map(o => o.id);
}

function knownOverlaps(all: Task[], id: string, overlap: string[]): void {
  for (const o of overlap) if (o === id || !all.some(x => x.id === o)) throw new Fail(`${id} may_overlap ${o}, which isn't another task on the board`);
}

// Why a todo task can't start now, or undefined if it can.
export function whyNot(board: Board, t: Task): string | undefined {
  for (const d of t.depends_on) {
    const dep = board.tasks.find(x => x.id === d);
    if (dep?.state !== "merged") return `depends on ${d} (${dep?.state ?? "missing"})`;
    if (dep.reverted !== undefined) return `depends on ${d} (reverted)`;
  }
  if (board.paused) return "the run is paused";
  if (overBudget(board)) return `budget: $${board.cost_usd} of $${board.budget_usd} spent`;
  // a cloud session's cost isn't in its report: with a figure missing, the stop above can't work
  const due = t.backend === "cloud" && board.budget_usd !== undefined ? board.tasks.filter(x => x.cost_due && x.id !== t.id) : [];
  if (due.length > 0) return `the budget stop needs what ${due.map(x => x.id).join(", ")} cost: read it from the session and record it (driver cost)`;
  const running = board.tasks.filter(x => x.state === "running");
  if (running.length >= board.concurrency) return `${running.length} running, the cap is ${board.concurrency}`;
  const other = clashing(board, t)[0];
  return other === undefined ? undefined : `its files clash with ${other}'s`;
}

// Why a task can't be reverted, or undefined: it must be merged and not reverted already, and no
// task that builds on it may be running, in review or merged (revert those first, or drop them).
export function revertProblem(board: Board, t: Task): string | undefined {
  if (t.state !== "merged") return `${t.id} is ${t.state}; only a merged task is reverted`;
  if (t.reverted !== undefined) return `${t.id} is reverted already`;
  const on = board.tasks.filter(x => x.depends_on.includes(t.id) && x.reverted === undefined && ["running", "review", "merged"].includes(x.state));
  if (on.length > 0) return `${on.map(x => x.id).join(", ")} ${on.length > 1 ? "build" : "builds"} on ${t.id}: revert or stop ${on.length > 1 ? "them" : "it"} first`;
  return undefined;
}

// Conservative: two globs clash when one's fixed prefix (before the first wildcard) starts with
// the other's. It may hold back tasks that wouldn't touch the same file, never the reverse.
export function clash(a: string[], b: string[]): boolean {
  const fixed = (g: string) => g.replace(/^\.\//, "").split(/[*?[{]/)[0]!;
  return a.some(x => b.some(y => fixed(x).startsWith(fixed(y)) || fixed(y).startsWith(fixed(x))));
}

function newTask(raw: unknown, parent: string): Task {
  if (typeof raw !== "object" || raw === null) throw new Fail("a task must be an object");
  const r = raw as Record<string, unknown>;
  const local = str(r.id, "id");
  if (!ID.test(local)) throw new Fail(`task id ${JSON.stringify(local)}: use a-z, 0-9 and -`);
  const prefix = parent ? `${parent}-` : "";
  const deps = strs(r.depends_on ?? [], "depends_on");
  const t: Task = {
    id: prefix + local,
    title: str(r.title, "title"),
    files: strs(r.files, "files"),
    depends_on: parent ? deps.map(d => prefix + d) : deps,
    done_check: str(r.done_check, "done_check"),
    backend: str(r.backend, "backend") as Backend,
    model: str(r.model, "model"),
    state: "todo",
    rounds: 0,
    cost_usd: 0,
  };
  if (t.files.length === 0) throw new Fail(`${t.id}: files can't be empty`);
  if (!BACKENDS.has(t.backend)) throw new Fail(`${t.id}: backend must be local, cloud, runner or subagent`);
  if (!ID.test(t.id)) throw new Fail(`task id ${t.id} is too long`);
  if (t.id === "main") throw new Fail("task id main is taken: the run's integration branch is bfw/<run>/main");
  if (t.id === "runners") throw new Fail("task id runners is taken: the runners' queue is bfw/<run>/runners");
  if (t.id === "lead") throw new Fail("task id lead is taken: driver cost lead=<usd> is the lead's own spend");
  if (r.budget_usd !== undefined) t.budget_usd = money(r.budget_usd, "budget_usd");
  if (r.brief !== undefined) t.brief = str(r.brief, "brief");
  if (parent) t.parent = parent;
  else if (r.may_overlap !== undefined) t.may_overlap = strs(r.may_overlap, "may_overlap");
  return t;
}

// Adds a batch, all or nothing: ids unique, deps known, no cycles.
function addTasks(board: Board, added: Task[]): void {
  const ids = new Set(board.tasks.map(t => t.id));
  for (const t of added) {
    if (ids.has(t.id)) throw new Fail(`task ${t.id} is already on the board`);
    ids.add(t.id);
  }
  for (const t of added) for (const d of t.depends_on) if (!ids.has(d)) throw new Fail(`${t.id} depends on ${d}, which isn't on the board`);
  for (const t of added) knownOverlaps([...board.tasks, ...added], t.id, t.may_overlap ?? []);
  noCycles([...board.tasks, ...added], added.map(t => t.id));
  board.tasks.push(...added);
}

function noCycles(all: Task[], from: string[]): void {
  const seen = new Map<string, "open" | "done">();
  const visit = (id: string, path: string[]): void => {
    if (seen.get(id) === "done") return;
    if (seen.get(id) === "open") throw new Fail(`dependency cycle: ${[...path, id].join(" → ")}`);
    seen.set(id, "open");
    for (const d of all.find(t => t.id === id)?.depends_on ?? []) visit(d, [...path, id]);
    seen.set(id, "done");
  };
  for (const id of from) visit(id, []);
}

export function parseReport(text: string, needSha = true): Record<string, unknown> {
  const blocks = [...text.matchAll(REPORT)];
  if (blocks.length === 0) throw new Error("no ```bfw-report block");
  let rep: unknown;
  try {
    rep = JSON.parse(blocks[blocks.length - 1]![1]!);
  } catch {
    throw new Error("the bfw-report block isn't JSON");
  }
  if (typeof rep !== "object" || rep === null || Array.isArray(rep)) throw new Error("the bfw-report block isn't an object");
  const r = rep as Record<string, unknown>;
  if (!["done", "failed", "split", "blocked"].includes(r.status as string)) throw new Error(`status ${JSON.stringify(r.status)}`);
  if (typeof r.summary !== "string") throw new Error("no summary");
  r.checks = Array.isArray(r.checks) ? r.checks.map(String) : [];
  r.left_running = Array.isArray(r.left_running) ? r.left_running.map(String) : [];
  if (needSha && r.status === "done" && (typeof r.verified_sha !== "string" || !SHA.test(r.verified_sha))) throw new Error("done without a verified_sha");
  if (r.status === "split" && (!Array.isArray(r.split) || r.split.length === 0)) throw new Error("split without sub-tasks");
  return r;
}

// ---------- input checks ----------

function need(b: Board | undefined): Board {
  if (b === undefined) throw new Fail("no board here yet: run init first");
  return b;
}

function find(board: Board, id: unknown): Task {
  const t = board.tasks.find(x => x.id === id);
  if (t === undefined) throw new Fail(`no task ${JSON.stringify(id)}`);
  return t;
}

function str(v: unknown, name: string): string {
  if (typeof v !== "string" || v.trim() === "") throw new Fail(`${name} must be a non-empty string`);
  return v;
}

function strs(v: unknown, name: string): string[] {
  if (!Array.isArray(v)) throw new Fail(`${name} must be a list of strings`);
  return v.map((x, i) => str(x, `${name}[${i}]`));
}

function money(v: unknown, name: string): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Fail(`${name} must be a number of dollars, 0 or more`);
  return round(v);
}

function posInt(v: unknown, name: string): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw new Fail(`${name} must be a whole number, 1 or more`);
  return v;
}

function round(n: number): number {
  const r = Math.round(n * 1e6) / 1e6;
  if (!Number.isFinite(r)) throw new Fail(`${n} dollars is too large`);
  return r;
}

// ---------- storage ----------

export function readBoard(dir: string): Board | undefined {
  const file = join(dir, "board.json");
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Board) : undefined;
}

// Runs one op under the lock; writes the board and a log line if the op changed it.
export function boardOp(dir: string, op: string, input: Record<string, unknown> = {}): string {
  const fn = OPS[op];
  if (fn === undefined) throw new Fail(`unknown op ${JSON.stringify(op)}\n${USAGE}`);
  const abs = resolve(dir);
  mkdirSync(abs, { recursive: true });
  return locked(abs, () => {
    const { board, out } = fn(readBoard(abs), input, abs);
    if (board !== undefined) {
      const tmp = join(abs, `board.json.${process.pid}.tmp`);
      writeFileSync(tmp, `${JSON.stringify(board, null, 2)}\n`);
      renameSync(tmp, join(abs, "board.json"));
      appendFileSync(join(abs, "log.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), op, input })}\n`);
    }
    return out;
  });
}

// A folder as the lock: mkdir is atomic. A lock older than 30 s is left by a crashed writer.
function locked<T>(dir: string, fn: () => T): T {
  const lock = join(dir, "board.lock");
  const until = Date.now() + 15_000;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      try {
        if (Date.now() - statSync(lock).mtimeMs > 30_000) rmdirSync(lock);
      } catch {
        // gone already
      }
      if (Date.now() > until) throw new Fail(`the board is locked (${lock}); another writer is stuck`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  try {
    return fn();
  } finally {
    rmdirSync(lock);
  }
}

// ---------- CLI ----------

function main(argv: string[]): number {
  if (argv.includes("--help") || argv[0] === "help" || argv.length === 0) {
    writeSync(1, `${USAGE}\n`);
    return argv.length === 0 ? 1 : 0;
  }
  const op = argv[0]!;
  const d = argv.indexOf("--dir");
  const dir = d >= 0 ? argv[d + 1] : undefined;
  if (!dir || dir.startsWith("--")) throw new Fail(`--dir <run folder> is required\n${USAGE}`);
  if (OPS[op] === undefined) throw new Fail(`unknown op ${JSON.stringify(op)}\n${USAGE}`);
  // a script's stdin may stay open with nothing on it, and these would wait for it forever
  const raw = NO_INPUT.has(op) ? "" : readFileSync(0, "utf8").trim();
  let input: unknown = {};
  if (raw !== "") {
    try {
      input = JSON.parse(raw);
    } catch {
      throw new Fail("the input on stdin isn't JSON");
    }
  }
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new Fail("the input must be a JSON object");
  writeSync(1, boardOp(dir, op, input as Record<string, unknown>));
  return 0;
}

if (import.meta.main) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err instanceof Fail ? err.message : `board: ${(err as Error)?.message ?? err}`}\n`);
    process.exitCode = 1;
  }
}
