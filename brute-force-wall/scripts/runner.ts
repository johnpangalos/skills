// brute-force-wall's cloud runner: runs in a cloud session that lends its machine to a run, so a
// run gets cloud CPU and memory for many tasks with one session start (and one archive) to
// approve, not one per task. The lead's driver hands it tasks through the branch
// bfw/<run>/runners on origin (queue/<runner>/<task>.json, written only by the driver). For each,
// it makes a worktree on bfw/<run>/<task>, runs install, and starts a fresh `claude -p` worker
// there, as the driver does on the lead's machine. When a worker exits, it pushes the branch with
// an empty report commit on top: the worker's last message (its bfw-report block), the round and
// the cost. The driver reads that like a cloud worker's report.
//
//   node .bfw/runner.ts --run <run> --name <runner> [--for <sec>] [--poll <sec>]
//
// Each call works for --for seconds (default 540, under a tool call's 10 minute limit) and exits;
// the session calls it again. Workers run detached, so they keep going between calls, and the next
// call reaps them: everything it knows is in .bfw/runner/<run>/ and on origin. It prints only what
// changed. When the runners branch is gone from origin (finish-run deletes it), it stops the
// workers it still has, prints "bfw-runner: stopped" and exits 0: then the session archives itself.
// It never force-pushes and pushes only bfw/<run>/<task> branches it was handed.
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;
const TOOLS = "Bash,Read,Edit,Write,Glob,Grep,Agent,Skill";
// Variables that would make a worker think it is a child of this session.
const PARENT_ENV = ["CLAUDECODE", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_SUBAGENT_MODEL", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_CHILD_SESSION"];

type Assignment = { task: string; round: number; branch: string; base: string; model: string; budget_usd?: number; install?: string; done_check: string; prompt: string; brief?: string };
type State = { round: number; pid?: number; session?: string; reported?: boolean };

class Fail extends Error {}

async function main(argv: string[]): Promise<number> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i]!;
    const v = argv[i + 1];
    if (!k.startsWith("--") || v === undefined) throw new Fail(`usage: node runner.ts --run <run> --name <runner> [--for <sec>] [--poll <sec>]`);
    flags[k.slice(2)] = v;
  }
  const run = flags.run ?? "";
  const name = flags.name ?? "";
  if (!NAME.test(run) || !NAME.test(name)) throw new Fail("--run and --name take a-z, 0-9 and -");
  const span = Number(flags.for ?? 540);
  const every = Number(flags.poll ?? 15);
  if (!(span > 0) || !(every > 0)) throw new Fail("--for and --poll take a number of seconds");
  const top = git(process.cwd(), "rev-parse", "--show-toplevel");
  if (top.code !== 0) throw new Fail("run it from inside the repo");
  if (signedOut()) throw new Fail("claude isn't signed in on this machine, so no worker can run here: say so and stop. The lead has to use cloud tasks instead");
  const r = new Runner(top.out.trim(), run, name);
  return await r.work(Date.now() + span * 1000, every * 1000);
}

// As the driver's: only a clear "not signed in" counts.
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

class Runner {
  repo: string;
  run: string;
  name: string;
  home: string;
  queueRef: string;
  quiet = false;
  skipped = new Set<string>();
  constructor(repo: string, run: string, name: string) {
    this.repo = repo;
    this.run = run;
    this.name = name;
    this.home = join(repo, ".bfw", "runner", run);
    this.queueRef = `refs/bfw-runner/${run}`;
    mkdirSync(join(this.home, "state"), { recursive: true });
    mkdirSync(join(this.home, "log"), { recursive: true });
    // the repo's Stop hook lets this session stop: it is a runner, not a worker, and runs no checks
    writeFileSync(join(repo, ".bfw", "runner-session"), `${run} ${name}\n`);
  }

  async work(until: number, every: number): Promise<number> {
    for (;;) {
      const q = this.queue();
      if (q === "gone") return this.stopped();
      if (q !== "unreachable") this.step(q);
      if (Date.now() + every > until) break;
      // a real wait, not a blocking one: Node reaps the workers this call started only while its
      // event loop runs, and one that exited unreaped still looks alive
      await new Promise(r => setTimeout(r, every));
    }
    const running = this.states().filter(([, s]) => s.pid !== undefined && !s.reported && alive(s.pid)).map(([t]) => t);
    console.log(`bfw-runner: ${running.length === 0 ? "idle" : `working on ${running.join(", ")}`}`);
    return 0;
  }

  // This runner's assignments, by task, from the runners branch; "gone" once the branch is.
  queue(): Map<string, Assignment> | "gone" | "unreachable" {
    const f = git(this.repo, "fetch", "-q", "origin", `+refs/heads/bfw/${this.run}/runners:${this.queueRef}`);
    if (f.code !== 0) {
      if (/couldn't find remote ref|not our ref/i.test(f.err)) return "gone";
      if (!this.quiet) console.log(`couldn't fetch bfw/${this.run}/runners: ${firstLine(f.err)}`);
      this.quiet = true;
      return "unreachable";
    }
    this.quiet = false;
    const q = new Map<string, Assignment>();
    const dir = `queue/${this.name}/`;
    for (const path of git(this.repo, "ls-tree", "-r", "--name-only", this.queueRef, "--", dir).out.split("\n").filter(Boolean)) {
      const a = parse(git(this.repo, "show", `${this.queueRef}:${path}`).out);
      const why = typeof a === "string" ? a : `${dir}${a.task}.json` !== path ? `it names task ${a.task}` : undefined;
      if (why !== undefined || typeof a === "string") {
        if (!this.skipped.has(path)) console.log(`skipped ${path}: ${why}`);
        this.skipped.add(path);
        continue;
      }
      q.set(a.task, a);
    }
    return q;
  }

  step(q: Map<string, Assignment>): void {
    // an assignment the lead took back (finished, stopped): its worker and worktree go
    for (const [task, s] of this.states()) {
      if (q.has(task)) continue;
      if (s.pid !== undefined && alive(s.pid)) kill(s.pid);
      this.drop(task);
      console.log(`${task}: released`);
    }
    for (const a of q.values()) {
      const s = this.state(a.task);
      try {
        if (s !== undefined && s.round > a.round) continue;
        if (s !== undefined && s.round === a.round) {
          if (s.reported) continue;
          if (s.pid !== undefined && alive(s.pid)) continue;
          if (s.pid !== undefined) {
            this.report(a, s);
            continue;
          }
        }
        if (this.reportedOnOrigin(a)) {
          this.save(a.task, { ...(s ?? {}), round: a.round, reported: true });
          continue;
        }
        this.begin(a, s);
      } catch (err) {
        console.log(`${a.task}: ${(err as Error).message}`);
      }
    }
  }

  // A round whose report is on origin already (a call before this one pushed it, and its state
  // was lost): it isn't run again.
  reportedOnOrigin(a: Assignment): boolean {
    const f = git(this.repo, "fetch", "-q", "origin", `refs/heads/${a.branch}`);
    if (f.code !== 0) return false;
    const msg = git(this.repo, "log", "-1", "--format=%B", "FETCH_HEAD").out;
    return msg.includes("```bfw-report") && new RegExp(`^bfw-round: ${a.round}$`, "m").test(msg);
  }

  begin(a: Assignment, s: State | undefined): void {
    const wt = this.tree(a.task);
    const have = git(this.repo, "rev-parse", "--verify", "--quiet", `refs/heads/${a.branch}`).out.trim();
    if (a.round === 0) {
      const f = git(this.repo, "fetch", "-q", "origin", `refs/heads/bfw/${this.run}/main`);
      if (f.code !== 0) throw new Fail(`couldn't fetch bfw/${this.run}/main: ${firstLine(f.err)}`);
      if (git(this.repo, "cat-file", "-e", `${a.base}^{commit}`).code !== 0) throw new Fail(`its base ${a.base} isn't on bfw/${this.run}/main`);
      if (!existsSync(wt)) must(this.repo, "worktree", "add", "-q", ...(have === "" ? ["-b", a.branch, wt, a.base] : [wt, a.branch]));
    } else {
      // a fix round builds on the last report, which is on origin
      const f = git(this.repo, "fetch", "-q", "origin", `refs/heads/${a.branch}`);
      if (f.code !== 0) throw new Fail(`couldn't fetch ${a.branch}: ${firstLine(f.err)}`);
      const tip = must(this.repo, "rev-parse", "FETCH_HEAD");
      if (!existsSync(wt)) must(this.repo, "worktree", "add", "-q", ...(have === "" ? ["-b", a.branch, wt, tip] : [wt, a.branch]));
      const ff = git(wt, "merge", "-q", "--ff-only", tip);
      if (ff.code !== 0) throw new Fail(`its worktree can't fast-forward to ${a.branch} on origin: ${firstLine(ff.err || ff.out)}`);
    }
    if (a.install !== undefined) {
      const r = spawnSync("sh", ["-c", a.install], { cwd: wt, encoding: "utf8", timeout: 900_000, killSignal: "SIGKILL" });
      if (r.status !== 0) {
        this.save(a.task, { round: a.round });
        return this.push(a, failed(`install failed (${a.install}): ${tail(`${r.stdout ?? ""}${r.stderr ?? ""}`)}`, must(wt, "rev-parse", "HEAD")), 0, undefined);
      }
    }
    // a fix round resumes the worker that did the task, if this machine still has its session;
    // otherwise a fresh one gets the brief with the findings
    const resume = a.round > 0 && s?.session !== undefined;
    const prompt = a.round === 0 || resume ? a.prompt : `${a.brief ?? ""}\n\n## The lead's review\n\n${a.prompt}`;
    const args = ["-p", ...(resume ? ["--resume", s!.session!] : []), "--model", a.model, "--output-format", "stream-json", "--verbose", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', "--tools", TOOLS, "--permission-mode", "acceptEdits", "--allowedTools", TOOLS];
    if (a.budget_usd !== undefined) args.push("--max-budget-usd", String(a.budget_usd));
    args.push("--", prompt);
    const env: Record<string, string | undefined> = { ...process.env, BFW_RUN: this.run, BFW_TASK: a.task, BFW_DONE_CHECK: a.done_check, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" };
    for (const k of PARENT_ENV) delete env[k];
    const stdout = openSync(this.log(a), "w");
    const stderr = openSync(join(this.home, "log", `${a.task}.err`), "a");
    // detached: it leads its own process group and outlives this call
    const child = spawn(process.env.BFW_CLAUDE || "claude", args, { cwd: wt, detached: true, stdio: ["ignore", stdout, stderr], env });
    closeSync(stdout);
    closeSync(stderr);
    if (child.pid === undefined) throw new Fail(`couldn't start ${process.env.BFW_CLAUDE || "claude"}`);
    child.unref();
    this.save(a.task, { round: a.round, pid: child.pid, ...(s?.session ? { session: s.session } : {}) });
    console.log(`${a.task}: worker ${child.pid}${a.round > 0 ? ` (fix round${resume ? ", resumed" : ""})` : ""}`);
  }

  // A worker exited: its last message, whatever it is, goes to the lead as the report.
  report(a: Assignment, s: State): void {
    const wt = this.tree(a.task);
    let text = "";
    let cost: number | undefined;
    let session = s.session;
    const file = this.log(a);
    for (const line of existsSync(file) ? readFileSync(file, "utf8").split("\n") : []) {
      try {
        const e = JSON.parse(line);
        if (typeof e?.session_id === "string") session = e.session_id;
        if (e?.type === "result") {
          text = typeof e.result === "string" ? e.result : "";
          cost = typeof e.total_cost_usd === "number" ? e.total_cost_usd : undefined;
        }
      } catch {
        // not a JSON line
      }
    }
    const head = must(wt, "rev-parse", "HEAD");
    if (!text.includes("```bfw-report")) {
      const err = join(this.home, "log", `${a.task}.err`);
      text = failed(`the worker ended without a bfw-report block${text ? `; its last message: ${text.slice(-300)}` : ""}${existsSync(err) ? `; its stderr: ${tail(readFileSync(err, "utf8"))}` : ""}`, head);
    }
    this.save(a.task, { ...s, ...(session ? { session } : {}) });
    this.push(a, text, cost, session);
  }

  // The branch goes to origin with an empty commit on top holding the report: never forced, so a
  // branch someone else moved is left alone (and the next call tries again).
  push(a: Assignment, text: string, cost: number | undefined, session: string | undefined): void {
    const wt = this.tree(a.task);
    const msg = `bfw-report\n\n${text.trim()}\n\nbfw-round: ${a.round}\nbfw-cost-usd: ${cost ?? 0}\n`;
    const sha = must(wt, "commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", msg);
    const p = git(wt, "push", "-q", "origin", `${sha}:refs/heads/${a.branch}`);
    if (p.code !== 0) throw new Fail(`couldn't push its report: ${firstLine(p.err || p.out)}`);
    // the branch here moves onto the report, so a fix round's commits go on top of it
    must(wt, "merge", "-q", "--ff-only", sha);
    this.save(a.task, { round: a.round, reported: true, ...(session ? { session } : {}) });
    const status = /"status"\s*:\s*"([a-z]+)"/.exec(text.slice(text.lastIndexOf("```bfw-report")))?.[1] ?? "?";
    console.log(`${a.task}: reported ${status}${a.round > 0 ? " (fix round)" : ""}`);
  }

  stopped(): number {
    for (const [task, s] of this.states()) {
      if (s.pid !== undefined && alive(s.pid)) kill(s.pid);
      this.drop(task);
    }
    console.log("bfw-runner: stopped");
    return 0;
  }

  drop(task: string): void {
    const wt = this.tree(task);
    // this machine's own worktree, made by this script: its work is on origin or no longer wanted.
    // Deleted, then pruned, as the driver's scratch checkouts are: never a forced git removal.
    rmSync(wt, { recursive: true, force: true });
    git(this.repo, "worktree", "prune");
    rmSync(join(this.home, "state", `${task}.json`), { force: true });
  }

  tree(task: string): string {
    return join(this.home, "wt", task);
  }

  log(a: Assignment): string {
    return join(this.home, "log", `${a.task}.r${a.round}.jsonl`);
  }

  state(task: string): State | undefined {
    const f = join(this.home, "state", `${task}.json`);
    try {
      return JSON.parse(readFileSync(f, "utf8")) as State;
    } catch {
      return undefined;
    }
  }

  states(): Array<[string, State]> {
    return readdirSync(join(this.home, "state"))
      .filter(f => f.endsWith(".json"))
      .map(f => [f.slice(0, -5), this.state(f.slice(0, -5))] as [string, State | undefined])
      .filter((x): x is [string, State] => x[1] !== undefined);
  }

  save(task: string, s: State): void {
    writeFileSync(join(this.home, "state", `${task}.json`), `${JSON.stringify(s)}\n`);
  }
}

function parse(text: string): Assignment | string {
  let a: Record<string, unknown>;
  try {
    a = JSON.parse(text);
  } catch {
    return "not JSON";
  }
  const strs = ["task", "branch", "base", "model", "done_check", "prompt"] as const;
  for (const k of strs) if (typeof a[k] !== "string" || a[k] === "") return `no ${k}`;
  if (!NAME.test(a.task as string)) return "a bad task name";
  if (!/^bfw\/[a-z0-9-]+\/[a-z0-9-]+$/.test(a.branch as string)) return "a branch outside bfw/<run>/";
  if (!/^[0-9a-f]{40}$/.test(a.base as string)) return "a base that isn't a commit sha";
  if (typeof a.round !== "number" || !Number.isInteger(a.round) || a.round < 0) return "a bad round";
  if (a.budget_usd !== undefined && !(typeof a.budget_usd === "number" && a.budget_usd > 0)) return "a bad budget_usd";
  for (const k of ["install", "brief"] as const) if (a[k] !== undefined && typeof a[k] !== "string") return `a bad ${k}`;
  return a as unknown as Assignment;
}

function failed(why: string, sha: string): string {
  return "```bfw-report\n" + JSON.stringify({ status: "failed", summary: `runner: ${why}`, verified_sha: sha, checks: [], left_running: [] }) + "\n```";
}

function tail(s: string): string {
  return s.trim().split("\n").slice(-5).join(" / ").slice(-500);
}

function firstLine(s: string): string {
  return s.trim().split("\n")[0] ?? "";
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

function kill(pid: number): void {
  for (const sig of ["SIGTERM", "SIGKILL"] as const) {
    try {
      process.kill(-pid, sig);
    } catch {
      // gone
    }
    if (sig === "SIGTERM") sleep(1000);
  }
}

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function git(cwd: string, ...args: string[]) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: r.stdout ?? "", err: r.stderr ?? "" };
}

function must(cwd: string, ...args: string[]): string {
  const r = git(cwd, ...args);
  if (r.code !== 0) throw new Fail(`git ${args.join(" ")}: ${firstLine(r.err || r.out)}`);
  return r.out.trim();
}

main(process.argv.slice(2)).then(
  code => {
    process.exitCode = code;
  },
  (err: unknown) => {
    if (!(err instanceof Fail)) throw err;
    process.stderr.write(`bfw-runner: ${err.message}\n`);
    process.exitCode = 1;
  },
);
