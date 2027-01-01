// brute-force-wall's ledger: every resource a run creates is written here *before* it is created,
// and cleanup acts only on what the ledger names. Run with Node (type stripping), from anywhere:
//
//   node ledger.ts plan <kind> --<field> <value>... --dir .bfw/<run>   → prints the record's id
//                                       (a worktree may add --copied <path,...>: ignored files
//                                        the run copies in, such as .env, which cleanup may delete)
//   node ledger.ts live <id> [--<field> <value>...] --dir …            (process: records start time
//                                                                       and command; dir: writes a
//                                                                       .bfw-owned marker)
//   node ledger.ts kept <id>… --reason <why> --dir …
//   node ledger.ts released <id>... --dir …     (cloud sessions: once the lead has seen them archived)
//   node ledger.ts list [--json] --dir …
//   node ledger.ts reconcile [--repo <path>] [--json] --dir …        compare with what exists
//   node ledger.ts cleanup [--apply] [--include-remote] [--id <id,...>] [--json] --dir …
//                                                                       dry run without --apply
//   node ledger.ts audit [--repo <path>] [--json] --dir …            exit 1 if anything is left
//
// The ledger is <dir>/ledger.jsonl, one JSON event per line, only ever appended to, so writers
// in several processes never overwrite each other. The run id is the folder's name. Orphans are
// worktrees and branches named bfw/<run>/… that the ledger doesn't hold: reported, never touched.
// git, gh and claude run as $BFW_GIT, $BFW_GH and $BFW_CLAUDE when set.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, closeSync, type Dirent, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, readSync, realpathSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { REBUILDABLE, repoRebuildable } from "./rebuildable.ts";

const KINDS: Record<string, string[]> = {
  process: ["pid"],
  worktree: ["repo", "path", "branch"],
  branch: ["repo", "name"],
  "remote-branch": ["repo", "remote", "name"],
  pr: ["repo", "number"],
  "claude-data": ["path"],
  dir: ["path"],
  "cloud-session": ["session"],
};
// Cleanup order: stop writers first; purge Claude's data while its folder still exists (purge
// finds it by the folder's real path); folders last.
const ORDER = Object.keys(KINDS);
const FLAGS = new Set(["apply", "include-remote", "json", "help"]);
const DONE = new Set(["released", "gone"]);
const MARKER = ".bfw-owned";

type Rec = { id: string; kind: string; state: string; reason?: string; error?: string; [field: string]: unknown };
type Event = { op: "plan" | "state" | "update"; id: string; at: string; kind?: string; state?: string; reason?: string; fields?: Record<string, unknown> };
type Args = { cmd: string; pos: string[]; opts: Record<string, string>; flags: Set<string> };

const USAGE = `usage: node ledger.ts <command> ... --dir <.bfw/run>
  plan <kind> --<field> <value>...   record a resource before creating it; prints its id
                                     (worktree: --copied <path,...> for ignored files the run
                                     copies in; remote-branch: --into <ref> it is merged into,
                                     default HEAD; branch, remote-branch: --result yes for the
                                     run's result, which cleanup leaves to the driver's
                                     finish-run; dir: the folder must not exist yet)
                                     kinds: ${Object.entries(KINDS).map(([k, f]) => `${k} (${f.join(", ")})`).join("; ")}
  live <id> [--<field> <value>...]   it exists now
  kept <id>… --reason <why>          left in place on purpose
  released <id>...                   cleaned up (cloud sessions cleanup asked to be archived:
                                     once you have seen them archived)
  discard <id> --sha <sha> --reason <why>
                                     delete a branch or remote branch even if unmerged, only
                                     while it is still at <sha>: the lead's judgment
  list [--json]                      every record and its state
  reconcile [--repo <path>] [--json] compare the ledger with what exists; report orphans
  cleanup [--apply] [--include-remote] [--id <id,...>] [--json]
                                     release what is safe; a dry run without --apply
  audit [--repo <path>] [--json]     print the command for branches only the owner can delete; exit 1 if anything is still live, asked or orphaned, or
                                     kept by cleanup with no reason the lead recorded`;

class Fail extends Error {}

function main(argv: string[]): number {
  const a = parse(argv);
  if (a.flags.has("help") || a.cmd === "help") return out(`${USAGE}\n`);
  const cmds: Record<string, (l: Ledger, a: Args) => number> = { plan, live, kept, released, discard, list, reconcile, cleanup, audit };
  const fn = cmds[a.cmd];
  if (fn === undefined) throw new Fail(`unknown command ${JSON.stringify(a.cmd)}\n${USAGE}`);
  if (!a.opts.dir) throw new Fail(`--dir <run folder> is required\n${USAGE}`);
  // Setup takes this script out of the sandbox for the lead's session, and a session in a
  // worker's worktree picks that up too, so it refuses a worker here: workers carry BFW_TASK,
  // and their working folder is under .bfw/, which they can't leave in an excluded command.
  if (process.env.BFW_TASK !== undefined || /(^|\/)\.bfw(\/|$)/.test(realpathSync(process.cwd())))
    throw new Fail("only the lead runs this, from the repo root: a worker reports to the lead instead");
  return fn(new Ledger(resolve(a.opts.dir)), a);
}

function parse(argv: string[]): Args {
  const pos: string[] = [];
  const opts: Record<string, string> = {};
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i]!;
    if (!t.startsWith("--")) {
      pos.push(t);
      continue;
    }
    const key = t.slice(2);
    if (FLAGS.has(key)) {
      flags.add(key);
      continue;
    }
    const v = argv[i + 1];
    if (v === undefined || v === "" || v.startsWith("--")) throw new Fail(`--${key} needs a value`);
    if (key in opts) throw new Fail(`--${key} given twice`);
    opts[key] = v;
    i++;
  }
  return { cmd: pos.shift() ?? "", pos, opts, flags };
}

class Ledger {
  readonly dir: string;
  readonly run: string;
  readonly file: string;
  constructor(dir: string) {
    this.dir = realOrResolved(dir);
    this.run = basename(dir);
    this.file = join(dir, "ledger.jsonl");
  }

  records(): Rec[] {
    const byId = new Map<string, Rec>();
    if (!existsSync(this.file)) return [];
    const lines = readFileSync(this.file, "utf8").split("\n");
    lines.forEach((line, n) => {
      if (line.trim() === "") return;
      let e: Event | undefined;
      try {
        e = JSON.parse(line);
      } catch {
        // a line cut short by a crash mid-write
      }
      if (typeof e !== "object" || e === null || typeof e.op !== "string" || typeof e.id !== "string") {
        process.stderr.write(`ledger: skipped unreadable line ${n + 1} of ${this.file}\n`);
        return;
      }
      if (e.op === "plan" && KINDS[e.kind ?? ""] !== undefined) byId.set(e.id, { ...e.fields, id: e.id, kind: e.kind!, state: "planned" });
      const r = byId.get(e.id);
      if (r === undefined) return;
      if (e.op === "update") {
        // what a record points at is fixed when it is planned
        const fixed = identityFields(r.kind);
        Object.assign(r, Object.fromEntries(Object.entries(e.fields ?? {}).filter(([k]) => !fixed.has(k))));
      }
      if (e.op === "state") {
        r.state = e.state!;
        if (e.reason !== undefined) r.reason = e.reason;
        if (e.state !== "live") delete r.error;
      }
    });
    return [...byId.values()];
  }

  get(id: string): Rec {
    const r = this.records().find(x => x.id === id);
    if (r === undefined) throw new Fail(`no record ${id} in ${this.file}`);
    return r;
  }

  append(e: Omit<Event, "at">): void {
    mkdirSync(this.dir, { recursive: true });
    // One write per event, with O_APPEND, so concurrent writers interleave whole lines. If a
    // crash left the last line unfinished, start on a fresh line so this one isn't glued to it.
    const line = `${JSON.stringify({ ...e, at: new Date().toISOString() })}\n`;
    appendFileSync(this.file, endsMidLine(this.file) ? `\n${line}` : line);
  }

  setState(r: Rec, state: string, reason?: string): void {
    this.append({ op: "state", id: r.id, state, ...(reason === undefined ? {} : { reason }) });
    r.state = state;
    if (reason !== undefined) r.reason = reason;
  }

  update(r: Rec, fields: Record<string, unknown>): void {
    this.append({ op: "update", id: r.id, fields });
    Object.assign(r, fields);
  }
}

// ---------- commands ----------

function plan(l: Ledger, a: Args): number {
  const kind = a.pos[0] ?? "";
  const need = KINDS[kind];
  if (need === undefined) throw new Fail(`unknown kind ${JSON.stringify(kind)}; kinds: ${ORDER.join(", ")}`);
  const fields: Record<string, unknown> = { ...a.opts };
  delete fields.dir;
  const missing = need.filter(f => !fields[f]);
  if (missing.length > 0) throw new Fail(`${kind} needs --${missing.join(", --")}`);
  // Real paths, so a /tmp → /private/tmp link can't make the same folder look like two.
  for (const f of ["repo", "path"]) if (typeof fields[f] === "string") fields[f] = realOrResolved(fields[f] as string);
  // A dir record means "this run makes this folder, and cleanup may delete it", so the folder
  // must not exist yet: adopting an existing one would let cleanup delete someone's files.
  // the id is printed in the audit and sent to claude: it must be one
  if (kind === "cloud-session" && !/^(session_|cse_)[A-Za-z0-9_-]{1,100}$/.test(a.opts.session!)) throw new Fail(`--session ${JSON.stringify(a.opts.session)} isn't a cloud session id (session_… or cse_…)`);
  if (kind === "dir" && lexists(a.opts.path!)) throw new Fail(`${a.opts.path} already exists; a dir record is for a folder the run is about to create`);
  const id = `${kind}-${randomBytes(4).toString("hex")}`;
  l.append({ op: "plan", id, kind, fields });
  return out(`${id}\n`);
}

function live(l: Ledger, a: Args): number {
  const r = movable(l, a);
  if (r.state === "asked") throw new Fail(`${r.id} was asked to archive itself; once it has, \`released ${r.id}\``);
  const fields: Record<string, unknown> = { ...a.opts };
  delete fields.dir;
  const fixed = Object.keys(fields).filter(k => identityFields(r.kind).has(k));
  if (fixed.length > 0) throw new Fail(`--${fixed.join(", --")} can't change after plan; plan a new record instead`);
  if (r.kind === "process") {
    const who = identity(Number(r.pid));
    if (who === undefined) throw new Fail(`process ${r.pid} is not running`);
    if (who === UNVERIFIABLE) process.stderr.write(`ledger: ps is unavailable here, so process ${r.pid} is recorded without its start time; cleanup will refuse to signal it\n`);
    else Object.assign(fields, who);
  }
  if (r.kind === "dir") {
    const st = lexists(String(r.path)) ? lstatSync(String(r.path)) : undefined;
    if (st === undefined || !st.isDirectory()) throw new Fail(`${r.path} is not a folder${st?.isSymbolicLink() ? " (it is a link)" : ""}; no marker written`);
    const marker = join(String(r.path), MARKER);
    const owner = existsSync(marker) ? readFileSync(marker, "utf8").trim() : undefined;
    if (owner === undefined) writeFileSync(marker, `${l.dir}\n`);
    else if (owner !== l.dir) process.stderr.write(`ledger: ${r.path} belongs to run ${owner}; no marker written\n`);
  }
  if (Object.keys(fields).length > 0) l.update(r, fields);
  l.setState(r, "live");
  return 0;
}

// Several ids keep them all for the one reason, or none if any id is wrong.
function kept(l: Ledger, a: Args): number {
  if (a.pos.length === 0) throw new Fail("kept needs a record id");
  const rs = a.pos.map(id => movable(l, { ...a, pos: [id] }));
  if (!a.opts.reason?.trim()) throw new Fail("kept needs --reason");
  for (const r of rs) {
    // the lead's own reason: cleanup leaves it alone and the audit accepts it
    if (r.kept_by !== "lead") l.update(r, { kept_by: "lead" });
    l.setState(r, "kept", a.opts.reason);
  }
  return 0;
}

// Deletes a branch the lead judged, merged or not: here with update-ref's old-value check, on a
// remote only while it is at the same commit, so nothing it didn't see goes.
function discard(l: Ledger, a: Args): number {
  const r = movable(l, a);
  const sha = a.opts.sha ?? "";
  if (!a.opts.reason?.trim()) throw new Fail("discard needs --reason");
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Fail("discard needs --sha <the full sha you judged>");
  const repo = String(r.repo);
  if (r.kind === "branch") {
    const now = git(repo, "rev-parse", "--verify", "--quiet", `refs/heads/${r.name}`).out.trim();
    if (now === "") return l.setState(r, "gone"), 0;
    if (now !== sha) throw new Fail(`${r.name} moved: it is at ${now}, not at ${sha}`);
    // update-ref doesn't look at worktrees: it would pull the branch out from under one
    if (git(repo, "worktree", "list", "--porcelain").out.split("\n").includes(`branch refs/heads/${r.name}`)) throw new Fail(`${r.name} is checked out in a worktree; remove the worktree first`);
    const d = git(repo, "update-ref", "-d", `refs/heads/${r.name}`, sha);
    if (d.code !== 0) throw new Fail(`couldn't delete ${r.name}: ${d.err.trim()}`);
  } else if (r.kind === "remote-branch") {
    const ls = git(repo, "ls-remote", String(r.remote), `refs/heads/${r.name}`);
    if (ls.code !== 0) throw new Fail(`couldn't reach ${r.remote}: ${ls.err.trim().split("\n")[0]}`);
    const now = ls.out.split(/\s/)[0] ?? "";
    if (now === "") return l.setState(r, "gone"), 0;
    if (now !== sha) throw new Fail(`${r.remote}/${r.name} moved: it is at ${now}, not at ${sha}`);
    // the lease makes the remote refuse if the branch moved since the check
    const d = git(repo, "push", "-q", `--force-with-lease=refs/heads/${r.name}:${sha}`, String(r.remote), `:refs/heads/${r.name}`);
    if (d.code !== 0 && refused(d.err)) {
      l.update(r, { kept_by: "owner", refused_sha: sha });
      l.setState(r, "kept", `${REFUSED}; discarded: ${a.opts.reason}`);
      throw new Fail(`${r.remote}/${r.name}: ${REFUSED}; the audit prints the command for its owner`);
    }
    if (d.code !== 0) throw new Fail(`couldn't delete ${r.remote}/${r.name}: ${d.err.trim().split("\n")[0]}`);
  } else throw new Fail(`${r.id} is a ${r.kind}: discard is for branches only`);
  l.setState(r, "released", `discarded: ${a.opts.reason}`);
  return 0;
}

function released(l: Ledger, a: Args): number {
  if (a.pos.length === 0) throw new Fail("released needs a record id");
  const rs = a.pos.map(id => movable(l, { ...a, pos: [id] }));
  for (const r of rs) l.setState(r, "released");
  return 0;
}

function movable(l: Ledger, a: Args): Rec {
  // an id past the first would be ignored without a word
  if (a.pos.length > 1) throw new Fail(`one record id at a time here, not ${a.pos.join(" ")}`);
  const r = l.get(a.pos[0] ?? "");
  if (DONE.has(r.state)) throw new Fail(`${r.id} is ${r.state}; it can't change state again`);
  return r;
}

function list(l: Ledger, a: Args): number {
  const rs = l.records();
  if (a.flags.has("json")) return out(`${JSON.stringify(rs, null, 2)}\n`);
  return out(rs.map(r => `${r.id}\t${r.state}\t${describe(r)}${r.reason ? `\t(${r.reason})` : ""}${r.error ? `\terror: ${r.error}` : ""}\n`).join(""));
}

type Report = { changes: Array<{ id: string; from: string; to: string }>; dirty: string[]; orphans: Array<Record<string, string>> };
type Compared = Report & { records: Rec[] };

function reconcile(l: Ledger, a: Args): number {
  const { records: _, ...rep } = compare(l, a.opts.repo, true);
  if (a.flags.has("json")) return out(`${JSON.stringify(rep, null, 2)}\n`);
  return out(
    [
      ...rep.changes.map(c => `${c.id}: ${c.from} → ${c.to}\n`),
      ...rep.dirty.map(id => `${id}: worktree has uncommitted changes\n`),
      ...rep.orphans.map(o => `orphan (not in the ledger, left alone): ${o.kind} ${o.branch ?? o.name} ${o.path ?? ""}\n`),
    ].join("") || "ledger matches what exists\n",
  );
}

// Brings planned/live records in line with what exists (in the ledger only when write is set),
// and lists the dirty worktrees and the orphans. The records come back with their new states.
function compare(l: Ledger, repo: string | undefined, write: boolean): Compared {
  const rs = l.records();
  const rep: Compared = { changes: [], dirty: [], orphans: [], records: rs };
  for (const r of rs) {
    if (r.state !== "planned" && r.state !== "live") continue;
    const there = exists(r);
    const to = there === true && r.state === "planned" ? "live" : there === false && r.state === "live" ? "gone" : undefined;
    if (to !== undefined) {
      rep.changes.push({ id: r.id, from: r.state, to });
      if (write) l.setState(r, to);
      else r.state = to;
    }
    if (r.kind === "worktree" && there === true && dirty(String(r.path))) rep.dirty.push(r.id);
  }
  const repos = new Set(rs.filter(r => typeof r.repo === "string").map(r => String(r.repo)));
  if (repo !== undefined) repos.add(realOrResolved(repo));
  const known = new Set(rs.flatMap(r => (r.kind === "worktree" ? [String(r.branch)] : r.kind === "branch" ? [String(r.name)] : [])));
  const prefix = `bfw/${l.run}/`;
  for (const rp of repos) {
    const seen = new Set<string>();
    for (const w of worktrees(rp)) {
      if (!w.branch?.startsWith(prefix)) continue;
      seen.add(w.branch);
      if (!known.has(w.branch)) rep.orphans.push({ kind: "worktree", repo: rp, path: w.path, branch: w.branch });
    }
    const refs = git(rp, "for-each-ref", "--format=%(refname:short)", `refs/heads/${prefix}`);
    for (const b of refs.code === 0 ? refs.out.split("\n").filter(Boolean) : []) {
      if (!known.has(b) && !seen.has(b)) rep.orphans.push({ kind: "branch", repo: rp, name: b });
    }
  }
  return rep;
}

type Action = { id: string; kind: string; what: string; result: "released" | "asked" | "kept" | "gone" | "error" | "manual" | "skipped" | "would"; detail?: string };

function cleanup(l: Ledger, a: Args): number {
  const apply = a.flags.has("apply");
  const remote = a.flags.has("include-remote");
  const only = a.opts.id === undefined ? undefined : new Set(a.opts.id.split(",").map(x => x.trim()));
  // A keep cleanup decided (a dirty worktree, an unmerged branch) is tried again: its cause may
  // be gone, or the owner has deleted a branch the remote wouldn't let us delete. A keep someone asked for with `kept --reason` stays.
  const open = (r: Rec) => r.state === "planned" || r.state === "live" || (r.state === "kept" && (r.kept_by === "cleanup" || r.kept_by === "owner"));
  const rs = compare(l, undefined, apply).records.filter(r => open(r) && (only === undefined || only.has(r.id)));
  rs.sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind));
  const actions: Action[] = [];
  const pruned = new Set<string>();
  const settle = (r: Rec, res: ReturnType<typeof release>) => {
    if (res.result === "error") {
      if (r.error !== res.detail) l.update(r, { error: res.detail }); // a repeat run adds nothing
    } else {
      const by = res.refused === undefined ? "cleanup" : "owner";
      if (res.result === "kept" && (r.kept_by !== by || r.refused_sha !== res.refused)) l.update(r, { kept_by: by, refused_sha: res.refused });
      // a repeat run that keeps it for the same reason adds nothing
      if (res.result !== r.state || (res.result === "kept" && res.detail !== r.reason)) l.setState(r, res.result, res.result === "kept" ? res.detail : undefined);
    }
    actions.push({ id: r.id, kind: r.kind, what: res.what, result: res.result, ...(res.detail ? { detail: res.detail } : {}) });
  };
  for (const r of rs) {
    const act = (what: string, result: Action["result"], detail?: string) => actions.push({ id: r.id, kind: r.kind, what, result, ...(detail ? { detail } : {}) });
    if (r.state === "planned" && exists(r) === false) {
      // reconcile found nothing there: it was never created. A remote branch, pr or session
      // can't be seen offline, so its release checks for itself.
      if (apply) l.setState(r, "gone");
      act(`never created ${describe(r)}`, apply ? "gone" : "would");
      continue;
    }
    if (r.result !== undefined && (r.kind === "branch" || r.kind === "remote-branch")) {
      act(`${describe(r)}: the run's result; finish-run judges it`, "skipped");
      continue;
    }
    if ((r.kind === "remote-branch" || r.kind === "pr" || r.kind === "cloud-session") && !remote) {
      act(`${describe(r)}: needs --include-remote`, "skipped");
      continue;
    }
    if (!apply) {
      act(plannedAction(r), "would");
      continue;
    }
    if (r.kind === "worktree") pruned.add(String(r.repo));
    settle(r, r.kind === "cloud-session" ? archiveSelf(r) : release(l, r));
  }
  for (const rp of pruned) git(rp, "worktree", "prune");
  const errors = actions.filter(x => x.result === "error").length;
  if (a.flags.has("json")) out(`${JSON.stringify({ apply, actions, errors }, null, 2)}\n`);
  else {
    const head = apply ? "" : "dry run: nothing changed; run with --apply to do this\n";
    out(head + (actions.map(x => `${x.result}\t${x.what}${x.detail ? ` (${x.detail})` : ""}\n`).join("") || "nothing to clean up\n"));
  }
  return errors > 0 ? 1 : 0;
}

function plannedAction(r: Rec): string {
  const verbs: Record<string, string> = {
    process: "stop",
    worktree: "remove (if clean)",
    branch: "delete (if merged)",
    "remote-branch": "delete (if merged)",
    pr: "close",
    dir: "delete (if ours)",
    "claude-data": "purge",
    "cloud-session": "archive",
  };
  return `${verbs[r.kind]} ${describe(r)}`;
}

function release(l: Ledger, r: Rec): { what: string; result: Action["result"]; detail?: string; refused?: string } {
  const what = `${plannedAction(r)}`;
  const failed = (cmd: { err: string; out: string }) => ({ what, result: "error" as const, detail: (cmd.err || cmd.out).trim().split("\n")[0] });
  switch (r.kind) {
    case "process": {
      const pid = Number(r.pid);
      const now = identity(pid);
      if (now === undefined) {
        // The worker exited, but what it started (a dev server) may still run in its group.
        const left = r.group === "1" ? leftInGroup(pid, r.started) : [];
        if (left === "not ours") return { what, result: "kept", detail: `its group ${pid} holds processes older than the worker, so they aren't its: stop them yourself, then run released on it` };
        if (left.length === 0) return { what, result: "gone", detail: "not running" };
        stop(pid, true);
        return { what, result: "released", detail: `the worker had exited; stopped what it left running: ${named(left)}` };
      }
      if (r.started === undefined) return { what, result: "error", detail: "recorded without its start time (ps was unavailable at live), so it can't be checked: stop it yourself, then run released on it" };
      if (now === UNVERIFIABLE) return { what, result: "error", detail: "can't check that this pid is still the recorded process (ps is unavailable, e.g. in the sandbox); run cleanup where ps works" };
      if (now === undefined || now.started !== r.started || now.command !== r.command) return { what, result: "gone", detail: "not running, or its pid now belongs to another process" };
      stop(pid, r.group === "1");
      return { what, result: "released" };
    }
    case "worktree": {
      const w = worktrees(String(r.repo)).find(x => samePath(x.path, String(r.path)));
      if (w === undefined) return { what, result: "gone" };
      if (w.branch !== r.branch) return { what, result: "kept", detail: `not ours: on ${w.branch ?? "a detached HEAD"}, not ${String(r.branch)}` };
      if (dirty(String(r.path))) return { what, result: "kept", detail: "uncommitted changes" };
      // git counts ignored files as clean, and `git worktree remove` deletes them with the rest.
      const precious = ignoredWork(r);
      if (precious === undefined) return failed({ err: "couldn't list the worktree's ignored files", out: "" });
      if (precious.length > 0) {
        const named = precious.slice(0, 5).join(", ") + (precious.length > 5 ? ` and ${precious.length - 5} more` : "");
        return { what, result: "kept", detail: `ignored files that aren't rebuildable: ${named}` };
      }
      // A server the worker or the lead started there would outlive the folder. One with a
      // terminal may be the user's own shell: it keeps the worktree instead.
      const running = processesIn(String(r.path));
      const term = running?.filter(p => p.tty) ?? [];
      if (term.length > 0) return { what, result: "kept", detail: `a process with a terminal runs in it: ${named(term)}; stop it or leave the folder` };
      for (const p of running ?? []) {
        const now = identity(p.pid);
        if (now !== undefined && now !== UNVERIFIABLE && now.started === p.started && now.command === p.command) stop(p.pid);
      }
      const c = git(String(r.repo), "worktree", "remove", String(r.path));
      if (c.code !== 0) return failed(c);
      const note = running === undefined ? "couldn't check for processes running in it" : running.length > 0 ? `stopped what ran in it: ${named(running)}` : undefined;
      return { what, result: "released", ...(note ? { detail: note } : {}) };
    }
    case "branch": {
      const c = git(String(r.repo), "branch", "-d", String(r.name));
      if (c.code === 0) return { what, result: "released" };
      if (/not fully merged/.test(c.err)) return { what, result: "kept", detail: "unmerged" };
      if (/checked out|used by worktree/.test(c.err)) return { what, result: "kept", detail: "checked out in a worktree" };
      return failed(c);
    }
    case "remote-branch": {
      const repo = String(r.repo);
      const ls = git(repo, "ls-remote", String(r.remote), `refs/heads/${r.name}`);
      if (ls.code !== 0) return failed(ls);
      const sha = ls.out.split(/\s/)[0];
      if (!sha) return { what, result: "gone" };
      const f = git(repo, "fetch", "-q", String(r.remote), `refs/heads/${r.name}`);
      if (f.code !== 0) return failed(f);
      // A cloud task's branch ends in an empty report commit that is never merged: judge the
      // commit under any empty ones at the tip.
      let work = sha;
      for (let i = 0; i < 10; i++) {
        const tree = git(repo, "rev-parse", `${work}^{tree}`).out.trim();
        const parent = git(repo, "rev-parse", "--verify", "--quiet", `${work}^1`).out.trim();
        // only a plain empty commit: a merge's other parents hold work of their own
        const merge = git(repo, "rev-parse", "--verify", "--quiet", `${work}^2`).code === 0;
        if (parent === "" || merge || git(repo, "rev-parse", `${parent}^{tree}`).out.trim() !== tree) break;
        work = parent;
      }
      // merged into the ref the run merges it into (--into), or the checkout's HEAD; a ref that
      // is gone by now (the integration branch, deleted after you merged it) falls back to HEAD
      const into = r.into !== undefined && git(repo, "rev-parse", "--verify", "--quiet", `${String(r.into)}^{commit}`).code === 0 ? String(r.into) : "HEAD";
      if (git(repo, "merge-base", "--is-ancestor", work, into).code !== 0) return { what, result: "kept", detail: `unmerged into ${into}` };
      // only the commit just judged: the remote refuses if someone pushed since
      const d = git(repo, "push", "-q", `--force-with-lease=refs/heads/${r.name}:${sha}`, String(r.remote), `:refs/heads/${r.name}`);
      if (d.code !== 0 && refused(d.err)) return { what, result: "kept", detail: REFUSED, refused: sha };
      return d.code === 0 ? { what, result: "released" } : failed(d);
    }
    case "pr": {
      const c = run(process.env.BFW_GH || "gh", ["pr", "close", String(r.number)], String(r.repo));
      return c.code === 0 ? { what, result: "released" } : failed(c);
    }
    case "dir": {
      const path = String(r.path);
      if (!existsSync(path)) return { what, result: "gone" };
      const marker = join(path, MARKER);
      const owner = existsSync(marker) ? readFileSync(marker, "utf8").trim() : undefined;
      if (owner !== l.dir || lstatSync(path).isSymbolicLink()) return { what, result: "kept", detail: `not ours (marker: ${owner ?? "none"})` };
      rmSync(path, { recursive: true, force: true });
      return { what, result: "released" };
    }
    case "claude-data": {
      const c = run(process.env.BFW_CLAUDE || "claude", ["purge", "-y", String(r.path)]);
      if (c.code !== 0) return failed(c);
      // purge leaves Claude Code's temp folder for the path (task output, a session's started
      // marker). Its name is the path with every character but letters, digits and - made -.
      const tmp = join(claudeTmp(), String(r.path).replace(/[^A-Za-z0-9-]/g, "-"));
      if (String(r.path).startsWith("/") && existsSync(tmp)) rmSync(tmp, { recursive: true, force: true });
      return { what, result: "released" };
    }
  }
  return { what, result: "skipped" };
}

// No command archives a cloud session, but the session can archive itself: its tools include
// archive_session. It asks before that tool runs, whatever the repo's settings allow, unless it
// runs in auto mode, which the driver starts it in (tested): then its own check decides. One
// started by hand waits for the user's approval there. The message waits if it is mid-turn.
function archiveSelf(r: Rec): ReturnType<typeof release> {
  const what = plannedAction(r);
  const session = String(r.session);
  const ask = `bfw cleanup: this session's task is finished and its result is saved in git. Call archive_session on this session (${session}) and nothing else.`;
  const wait = Number(process.env.BFW_ARCHIVE_TIMEOUT_SEC) || 120;
  const c = spawnSync(process.env.BFW_CLAUDE || "claude", ["-p", ask, "--cloud", session], { encoding: "utf8", timeout: wait * 1000, killSignal: "SIGKILL" });
  if (c.error) return { what, result: "error", detail: (c.error as NodeJS.ErrnoException).code === "ETIMEDOUT" ? `the session didn't answer in ${wait}s` : c.error.message };
  if (c.status !== 0) return { what, result: "error", detail: (c.stderr || c.stdout).trim().split("\n")[0] ?? "" };
  // asked, not released: the CLI can't see whether it did, and one waiting at a permission
  // prompt never will. The audit holds until the lead has seen it archived.
  return { what, result: "asked", detail: `asked the session to archive itself; see https://claude.ai/code/${session}` };
}

function audit(l: Ledger, a: Args): number {
  const rep = compare(l, a.opts.repo, false);
  // a keep counts only with the lead's reason: one cleanup decided (unmerged, dirty) still needs
  // the lead to fix it or say why it stays
  const left = rep.records.filter(r => r.state === "planned" || r.state === "live" || r.state === "asked" || (r.state === "kept" && (!r.reason?.trim() || r.kept_by === "cleanup")));
  // anything still running in the run's folder, whoever started it (the lead's dev server too)
  const running = processesIn(l.dir);
  const ok = left.length === 0 && rep.orphans.length === 0 && (running?.length ?? 0) === 0;
  const owners = rep.records.filter(r => r.state === "kept" && r.kept_by === "owner");
  const unchecked = running === undefined ? `audit: couldn't check for processes running in ${l.dir}\n` : "";
  if (a.flags.has("json")) out(`${JSON.stringify({ ok, left, orphans: rep.orphans, running: running ?? null, for_owner: owners.length > 0 ? ownersCommand(owners) : null }, null, 2)}\n`);
  else
    out(
      unchecked +
        (owners.length > 0 ? `left on purpose: ${owners.length} branch${owners.length > 1 ? "es" : ""} the remote won't let this session delete. The owner deletes ${owners.length > 1 ? "them" : "it"} with this, in their own clone:\n  ${ownersCommand(owners)}\n` : "") +
        (ok
          ? "audit: nothing left behind\n"
          : [
              ...left.map(r => `left: ${r.id} ${r.state} ${describe(r)}${r.kept_by === "cleanup" ? ` (kept by cleanup (${r.reason}))` : ""}${r.state === "asked" ? asked(r) : ""}\n`),
              ...rep.orphans.map(o => `orphan: ${o.kind} ${o.branch ?? o.name} ${o.path ?? ""}\n`),
              ...(running ?? []).map(p => `left: process ${p.pid} ${p.command} runs in ${p.cwd}\n`),
            ].join("")),
    );
  return ok ? 0 : 1;
}

const REFUSED = "the remote doesn't allow deleting it from here";

// Whether a push that deletes a branch failed because it isn't allowed (a cloud session's access
// to GitHub, a protected branch), which no retry here gets past; a branch that moved since, a
// race or a lost connection isn't that.
function refused(err: string): boolean {
  if (/stale info|cannot lock ref|failed to update ref/i.test(err)) return false;
  return /\b403\b|permission|denied|denying|prohibited|not allowed|protected branch|\[remote rejected\]/i.test(err);
}

// One command that deletes the branches, each only at the commit that was judged.
function ownersCommand(rs: Rec[]): string {
  const byRemote = new Map<string, Rec[]>();
  for (const r of rs) byRemote.set(String(r.remote), [...(byRemote.get(String(r.remote)) ?? []), r]);
  return [...byRemote].map(([remote, of]) => ["git push", ...of.map(r => `--force-with-lease=refs/heads/${r.name}:${r.refused_sha}`), remote, ...of.map(r => `:refs/heads/${r.name}`)].join(" ")).join("; ");
}

// What the lead does about a session asked to archive itself.
function asked(r: Rec): string {
  return ` (asked to archive itself: once https://claude.ai/code/${r.session} shows it archived, run \`ledger released ${r.id}\`; if it waits at a permission prompt (a session started by hand, not in auto mode), the user approves or archives it there)`;
}

// ---------- what exists ----------

function exists(r: Rec): boolean | undefined {
  switch (r.kind) {
    case "process": {
      const now = identity(Number(r.pid));
      if (now === undefined) {
        // the worker is gone, but not while what it started still runs in its group
        const left = r.group === "1" ? leftInGroup(Number(r.pid), r.started) : [];
        return left === "not ours" || left.length > 0;
      }
      if (now === UNVERIFIABLE) return r.state === "planned" ? true : undefined;
      if (r.started === undefined) return true; // planned: nothing to compare yet
      return now.started === r.started && now.command === r.command;
    }
    case "worktree":
      return worktrees(String(r.repo)).some(w => samePath(w.path, String(r.path)));
    case "branch":
      return git(String(r.repo), "rev-parse", "--verify", "--quiet", `refs/heads/${r.name}`).code === 0;
    case "dir":
      return existsSync(String(r.path));
  }
  return undefined; // remote branches, prs, claude data, cloud sessions: not checked offline
}

const UNVERIFIABLE = "unverifiable";

// Start time and command line; undefined if the pid isn't a live process (zombies count as gone);
// UNVERIFIABLE if it is alive but ps can't be run (the macOS sandbox blocks it).
function identity(pid: number): { started: string; command: string } | undefined | typeof UNVERIFIABLE {
  if (!Number.isInteger(pid) || pid <= 0) return undefined;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EPERM") return undefined;
  }
  const st = run("ps", ["-o", "stat=", "-p", String(pid)]);
  if (st.code === 127 || /not permitted/i.test(st.err)) return UNVERIFIABLE;
  if (st.code !== 0 || st.out.trim() === "" || st.out.trim().startsWith("Z")) return undefined;
  const started = run("ps", ["-o", "lstart=", "-p", String(pid)]).out.trim();
  const command = run("ps", ["-o", "command=", "-p", String(pid)]).out.trim();
  return started && command ? { started, command } : undefined;
}

// What still runs in the process group a worker led, after the worker itself exited. A pid isn't
// reused while a group with that id has members, so with the leader gone the group is the one it
// made, unless the pid was reused after the group emptied and a newer process made a group of its
// own: then its members started before the worker did not, so any member older than the worker
// makes it "not ours".
function leftInGroup(pgid: number, started: unknown): Array<{ pid: number; command: string }> | "not ours" {
  if (typeof started !== "string" || !Number.isFinite(Date.parse(started))) return [];
  try {
    process.kill(-pgid, 0);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EPERM") return [];
  }
  const ps = run("ps", ["-A", "-o", "pid=", "-o", "pgid="]);
  if (ps.code !== 0) return [];
  const members: Array<{ pid: number; command: string }> = [];
  for (const line of ps.out.split("\n")) {
    const [pid, group] = line.trim().split(/\s+/).map(Number);
    if (group !== pgid || !pid) continue;
    const who = identity(pid);
    if (who === undefined || who === UNVERIFIABLE) continue;
    if (Date.parse(who.started) < Date.parse(started)) return "not ours";
    members.push({ pid, command: who.command });
  }
  return members;
}

// The processes whose working folder is dir or inside it, with what identifies them (to check
// before a signal) and whether they have a terminal. undefined when they can't be listed (no
// lsof and no /proc, or the sandbox hiding them).
function processesIn(dir: string): Array<{ pid: number; cwd: string; command: string; started: string; tty: boolean }> | undefined {
  // in the sandbox lsof lists only the processes it may see, without an error: ps refusing to
  // run on this very process is the sign
  if (identity(process.pid) === UNVERIFIABLE) return undefined;
  const root = realOrResolved(dir);
  const cwds: Array<[number, string]> = [];
  const l = run("lsof", ["-n", "-P", "-w", "-d", "cwd", "-F", "pn"]);
  if (l.code !== 127 && l.out.trim() !== "") {
    let pid = 0;
    for (const line of l.out.split("\n")) {
      if (line.startsWith("p")) pid = Number(line.slice(1));
      else if (line.startsWith("n") && pid > 0) cwds.push([pid, line.slice(1)]);
    }
  } else if (existsSync("/proc/self/cwd")) {
    for (const n of readdirSync("/proc")) {
      if (!/^\d+$/.test(n)) continue;
      try {
        cwds.push([Number(n), readlinkSync(`/proc/${n}/cwd`)]);
      } catch {
        // gone, or not ours to read
      }
    }
  } else return undefined;
  const found = [];
  for (const [pid, cwd] of cwds) {
    if (pid === process.pid || (cwd !== root && !cwd.startsWith(`${root}/`))) continue;
    const who = identity(pid);
    if (who === UNVERIFIABLE) return undefined; // ps is blocked: the list can't be trusted
    if (who === undefined) continue;
    const tty = run("ps", ["-o", "tty=", "-p", String(pid)]).out.trim();
    found.push({ pid, cwd, ...who, tty: tty !== "" && !/^\?+$/.test(tty) });
  }
  return found;
}

function named(ps: Array<{ pid: number; command: string }>): string {
  return ps.map(p => `${p.pid} ${p.command.slice(0, 80)}`).join(", ");
}

// Stops a process we checked is the one recorded. With group, the process leads its own group
// (it was started detached), and the signals go to the whole group: what it started stops too.
// The group is signalled only after the leader was checked, and a pid can't be reused while its
// group still has members, so the group is ours.
function stop(pid: number, group = false): void {
  const grace = Number(process.env.BFW_GRACE_MS) || 5000;
  const target = group ? -pid : pid;
  try {
    process.kill(target, "SIGTERM");
  } catch {
    return;
  }
  const gone = () => {
    if (!group) return identity(pid) === undefined;
    try {
      process.kill(target, 0);
      return false;
    } catch {
      return true;
    }
  };
  const until = Date.now() + grace;
  while (Date.now() < until) {
    if (gone()) return;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
  try {
    process.kill(target, "SIGKILL");
  } catch {
    // already gone
  }
}

function worktrees(repo: string): Array<{ path: string; branch?: string }> {
  const c = git(repo, "worktree", "list", "--porcelain");
  if (c.code !== 0) return [];
  return c.out
    .split("\n\n")
    .map(block => {
      const path = /^worktree (.+)$/m.exec(block)?.[1];
      const branch = /^branch refs\/heads\/(.+)$/m.exec(block)?.[1];
      return { path: path ?? "", ...(branch ? { branch } : {}) };
    })
    .filter(w => w.path !== "");
}

function claudeTmp(): string {
  if (process.env.BFW_CLAUDE_TMP) return process.env.BFW_CLAUDE_TMP;
  return `${process.platform === "darwin" ? "/private/tmp" : "/tmp"}/claude-${process.getuid?.() ?? 0}`;
}

// The real path, so a /tmp → /private/tmp link can't make one folder look like two. For a path
// that doesn't exist yet, the real path of its nearest existing parent plus the rest.
function realOrResolved(p: string): string {
  const abs = resolve(p);
  if (existsSync(abs)) return realpathSync(abs);
  const parent = dirname(abs);
  return parent === abs ? abs : join(realOrResolved(parent), basename(abs));
}

function lexists(p: string): boolean {
  try {
    lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

function identityFields(kind: string): Set<string> {
  return new Set(["id", "kind", "state", ...(KINDS[kind] ?? [])]);
}

function endsMidLine(file: string): boolean {
  if (!existsSync(file)) return false;
  const fd = openSync(file, "r");
  try {
    const size = fstatSync(fd).size;
    if (size === 0) return false;
    const last = Buffer.alloc(1);
    readSync(fd, last, 0, 1, size - 1);
    return last[0] !== 0x0a;
  } finally {
    closeSync(fd);
  }
}

function samePath(a: string, b: string): boolean {
  const real = (p: string) => (existsSync(p) ? realpathSync(p) : p);
  return a === b || real(a) === real(b);
}

// The worktree's ignored files that are neither rebuildable nor copied in by the run (the
// record's comma-separated --copied paths), or undefined if git can't list them.
function ignoredWork(r: Rec): string[] | undefined {
  // "matching" stops at the folder an ignore rule names (node_modules/) instead of folding a
  // folder of ignored files into one entry (config/ for config/local.sqlite).
  const c = git(String(r.path), "status", "--porcelain", "--ignored=matching", "--untracked-files=all", "-z");
  if (c.code !== 0) return undefined;
  const rebuildable = new Set([...REBUILDABLE, ...repoRebuildable(String(r.repo))]);
  const copied = new Set(String(r.copied ?? "").split(",").map(x => x.trim().replace(/^\.\//, "")).filter(Boolean));
  return c.out
    .split("\0")
    .filter(e => e.startsWith("!! "))
    .map(e => e.slice(3))
    .flatMap(p => {
      // Only the entry's own name: what an ignored folder holds is listed as the folder alone,
      // so a file listed by itself under src/build/ was ignored for its own sake.
      const bare = p.replace(/\/$/, "");
      if (copied.has(bare) || rebuildable.has(basename(bare))) return [];
      if (!p.endsWith("/")) return [p];
      // A folder the run copied files into (config/ for config/local.json) is fine when every
      // file in it is one of those; otherwise the files that aren't are named.
      const inside = filesUnder(join(String(r.path), bare)).map(f => `${bare}/${f}`);
      if (!inside.some(f => copied.has(f))) return [p];
      return inside.filter(f => !copied.has(f));
    });
}

// Every file and link under a folder, as paths relative to it.
function filesUnder(dir: string): string[] {
  return (readdirSync(dir, { recursive: true, withFileTypes: true }) as Dirent[])
    .filter(e => !e.isDirectory())
    .map(e => relative(dir, join(e.parentPath, e.name)));
}


function dirty(path: string): boolean {
  const c = git(path, "status", "--porcelain");
  return c.code !== 0 || c.out.trim() !== "";
}

function describe(r: Rec): string {
  const f = (k: string) => (r[k] === undefined ? "" : String(r[k]));
  switch (r.kind) {
    case "process":
      return `process ${f("pid")} ${f("command")}`.trim();
    case "worktree":
      return `worktree ${f("path")} (${f("branch")})`;
    case "branch":
      return `branch ${f("name")}`;
    case "remote-branch":
      return `remote branch ${f("remote")}/${f("name")}`;
    case "pr":
      return `pr #${f("number")}`;
    case "dir":
      return `folder ${f("path")}`;
    case "claude-data":
      return `Claude Code data for ${f("path")}`;
    case "cloud-session":
      return `cloud session ${f("session")}`;
  }
  return `${r.kind}`;
}

// ---------- processes and output ----------

function git(cwd: string, ...args: string[]) {
  return run(process.env.BFW_GIT || "git", args, cwd);
}

function run(cmd: string, args: string[], cwd?: string) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  return { code: r.error ? 127 : r.status ?? 1, out: r.stdout ?? "", err: r.error ? String(r.error.message) : (r.stderr ?? "") };
}

function out(text: string): number {
  writeSync(1, text);
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  const msg = err instanceof Fail ? err.message : `ledger: ${(err as Error)?.message ?? err}`;
  try {
    process.stderr.write(`${msg}\n`);
  } catch {
    // stderr is gone too
  }
  process.exitCode = 1;
}
