// brute-force-wall's mod. It gives the lead:
//   - the bfw_board tool: the board ops (scripts/board.ts) without a shell;
//   - /bfw status | pause | resume | budget <usd> | cleanup [--apply] [--include-remote] | abort | pane;
//   - a pane with the current run's tasks, refreshed from board.json: a local worker whose log has
//     stopped growing says so, and each cloud runner has a row with its session's link, marked when
//     it has had its task so long that it may be waiting for an answer;
//   - the judge guard. In a run it denies what could undo or bypass the run's checks: in the lead's
//     session, git and gh commands (push to main, merge a PR, reset --hard, force deletes); in a
//     worker's worktree, those and edits to the files that judge the work. It reads commands
//     with hooks/shell.ts, and logs each deny to .bfw/<run>/guard.jsonl. Outside a run it does
//     nothing;
//   - the spawn policy, in the lead's session during a run: a subagent task (described "bfw
//     <id>") runs on its board model and only while running; any other subagent runs on Haiku
//     unless it asks for Sonnet, never on the lead's own model; and live subagents stay within
//     the run's concurrency.
// The current run is the one named in <session cwd>/.bfw/current. The scripts do the work; the
// mod only runs them, so the board's rules live in one place.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { BfwBoardView, BfwRunnerView } from '../types'
import { normal, wouldDeny } from './guard.ts'

const PANE = 'bfw'
const TOOL = 'bfw_board'
const OPS = ['add', 'move', 'report', 'cost', 'pause', 'resume', 'budget', 'next', 'show', 'status']
const MIN = 60_000
const QUIET = 15 * MIN // a local worker that wrote nothing to its log for this long is worth a look
const LONG = 60 * MIN // a runner this long on one task is worth a look
const FIRST = 15 * MIN // and one that hasn't finished anything yet, sooner: it may never have started
const board = atom({ plugin: 'brute-force-wall', key: 'board' } as const, null, { shape: 'board-2' })

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({
      name: 'bfw',
      description: 'brute-force-wall: the current run',
      argumentHint: 'status | pause | resume | budget <usd> | cleanup [--apply] [--include-remote] | abort | pane',
    })
    await $.tool.register({
      name: TOOL,
      description:
        "Changes or reads the current brute-force-wall run's board (.bfw/<run>/board.json) with its rules checked: add tasks, move a task, read a worker's report, add cost, pause, resume, set the budget, list what can start next, show it.",
      whenToUse: 'While leading a brute-force-wall run, for every board change.',
      inputSchema: {
        type: 'object',
        properties: {
          op: { type: 'string', enum: OPS },
          input: { type: 'object', description: "The op's input, as scripts/board.ts --help describes it." },
        },
        required: ['op'],
      },
    })
    $.clock.every(3000, () => void refresh($))
    if ((await runDir($)) !== undefined) void $.ui.open({ id: PANE, title: 'brute-force-wall' })
    return started
  })

  on('tool.run', { tool: 'mcp__brute-force-wall__bfw_board' }, async ($, e) => {
    const input = e as unknown as { op?: string; input?: Record<string, unknown> }
    if (!input.op || !OPS.includes(input.op)) return { deny: `op must be one of ${OPS.join(', ')}` }
    const r = await script($, 'board.ts', [input.op], JSON.stringify(input.input ?? {}))
    if (r.exitCode !== 0) return { deny: r.stderr.trim() || `board ${input.op} failed` }
    void refresh($)
    return { result: { output: r.stdout }, content: [{ type: 'text', text: r.stdout }] }
  }).catch(() => ({ deny: 'bfw_board: the mod failed to run the board script' }))

  on('command.run', { command: 'bfw' }, async ($, e) => {
    const [sub = 'status', ...rest] = e.args.trim().split(/\s+/).filter(Boolean)
    if (sub === 'pane') {
      await $.ui.open({ id: PANE, title: 'brute-force-wall' })
      return { text: 'brute-force-wall pane opened.' }
    }
    if ((await runDir($)) === undefined) return { text: 'No brute-force-wall run here (.bfw/current names none).' }
    if (sub === 'status' || sub === 'pause' || sub === 'resume') return { text: await say($, 'board.ts', [sub], '{}') }
    if (sub === 'budget') {
      if (!/^\d+(\.\d+)?$/.test(rest[0] ?? '')) return { text: 'Usage: /bfw budget <dollars>' }
      const usd = Number(rest[0])
      return { text: await say($, 'board.ts', ['budget'], JSON.stringify({ usd })) }
    }
    if (sub === 'cleanup') {
      if (rest.some(a => a !== '--apply' && a !== '--include-remote')) return { text: 'Usage: /bfw cleanup [--apply] [--include-remote]' }
      return { text: await say($, 'ledger.ts', ['cleanup', ...new Set(rest)], '') }
    }
    if (sub === 'abort') return { text: await abort($) }
    return { text: `Unknown: /bfw ${sub}. Try status, pause, resume, budget <usd>, cleanup [--apply] [--include-remote], abort or pane.` }
  })

  on('tool.call', async ($, e, next) => {
    const at = await place($)
    if (at === undefined) return next(e)
    const why = wouldDeny(String(e.tool), e as unknown as Record<string, unknown>, await $.session.cwd(), { worker: at.worker })
    if (why === undefined) return next(e)
    await logGuard($, at.dir, String(e.tool), why).catch(() => undefined)
    return {
      deny: `brute-force-wall's guard: ${why}. A run never does this${at.worker ? ': if your task needs it, stop and say so in your report' : ''}.`,
    }
  }).catch(($, e, next) => next(e)) // a guard that fails lets the call through: the deny rules still hold

  on('agent.spawn', async ($, e, next) => {
    const dir = await runDir($)
    if (dir === undefined) return next(e)
    const b = JSON.parse(await $.fs.read(`${dir}/board.json`)) as { concurrency?: number; tasks?: Array<{ id: string; state: string; backend: string; model?: string }> }
    const cap = typeof b.concurrency === 'number' ? b.concurrency : 3
    const live = (await $.agent.list()).filter(a => a.status === 'pending' || a.status === 'running' || a.status === 'waiting').length
    if (live >= cap) return { deny: `brute-force-wall: ${live} subagents are running, the run's concurrency is ${cap}; wait for one to finish` }
    const id = /^bfw\s+([a-z0-9][a-z0-9-]*)\b/.exec(e.description)?.[1]
    if (id !== undefined) {
      const t = (b.tasks ?? []).find(x => x.id === id)
      if (t === undefined || t.backend !== 'subagent') return { deny: `brute-force-wall: no subagent task ${id} on the board` }
      if (t.state !== 'running') return { deny: `brute-force-wall: ${id} is ${t.state}; B move it to running first` }
      return next({ ...e, model: t.model ?? 'haiku' })
    }
    return next({ ...e, model: cheap(e.model) })
  }).catch(($, e, next) => next(e)) // a policy that fails leaves the spawn as asked

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Link, Text } = $.ui.resolve(e)
    const b = await read($, board)
    if (b === null) return <Text dimColor>No brute-force-wall run here.</Text>
    const budget = b.budget_usd === undefined ? '' : ` of $${b.budget_usd}`
    return (
      <Box flexDirection="column">
        <Text bold>
          {b.run}: ${b.cost_usd.toFixed(2)}
          {budget}
          {b.paused ? ' · paused' : ''}
        </Text>
        {b.tasks.length === 0 && <Text dimColor>No tasks yet.</Text>}
        {b.tasks.map(t => (
          <Text dimColor={t.state === 'merged'}>
            {t.id} · {t.state} · {t.backend}
            {t.rounds > 0 ? ' · fix round' : ''} · ${t.cost_usd.toFixed(2)}
            {t.reason ? ` · ${t.reason.slice(0, 60)}` : ''}
            {t.quiet ? ` · ${t.quiet}` : ''}
          </Text>
        ))}
        {(b.runners ?? []).map(r => (
          <Box gap={1}>
            <Text color={r.look ? 'warning' : undefined} dimColor={!r.look}>
              {r.name} · {r.doing}
              {r.look ? ' · may be waiting for you' : ''}
            </Text>
            {r.url && <Link href={r.url}>open</Link>}
          </Box>
        ))}
      </Box>
    )
  })
}

// A subagent's model in a run: Haiku unless it asks for Sonnet; the lead's own (Opus, Fable,
// inherit) is never one.
function cheap(model: string | undefined): string {
  if (model === undefined || /haiku/i.test(model)) return 'haiku'
  return 'sonnet'
}

// Where the guard applies: a worker's worktree (.bfw/<run>/worktrees/<task>, the integration
// worktree excepted), a reviewer's checkout (.bfw/<run>/scratch/review-<task>) or a folder with a current run, the lead's. Undefined anywhere else.
async function place($: EngineInterface): Promise<{ dir: string; worker: boolean } | undefined> {
  const cwd = normal(await $.session.cwd())
  const m = /^(.*)\/\.bfw\/([a-z0-9][a-z0-9-]*)\/(?:worktrees|scratch(?=\/review-))\/([^/]+)$/.exec(cwd)
  if (m && m[3] !== '_integration' && (await $.fs.exists(`${m[1]}/.bfw/${m[2]}/board.json`))) return { dir: `${m[1]}/.bfw/${m[2]}`, worker: true }
  const dir = await runDir($)
  return dir === undefined ? undefined : { dir, worker: false }
}

// The current run's folder, or undefined when .bfw/current names none.
async function runDir($: EngineInterface): Promise<string | undefined> {
  const cwd = await $.session.cwd()
  const current = `${cwd}/.bfw/current`
  if (!(await $.fs.exists(current))) return undefined
  const run = (await $.fs.read(current)).trim()
  return /^[a-z0-9][a-z0-9-]*$/.test(run) ? `${cwd}/.bfw/${run}` : undefined
}

async function script($: EngineInterface, name: string, args: string[], stdin: string) {
  const dir = await runDir($)
  if (dir === undefined) return { exitCode: 1, stdout: '', stderr: 'No brute-force-wall run here (.bfw/current names none).' }
  return $.process.run(['node', `${$.plugin.root}/scripts/${name}`, ...args, '--dir', dir], { cwd: await $.session.cwd(), stdin, timeoutMs: 120_000 })
}

async function say($: EngineInterface, name: string, args: string[], stdin: string): Promise<string> {
  const r = await script($, name, args, stdin)
  void refresh($)
  return `${r.stdout}${r.exitCode === 0 ? '' : r.stderr}`.trim() || '(no output)'
}

// Stops every running local worker and blocks every running cloud task (its session is stopped
// in the app), then shows what cleanup would release.
async function abort($: EngineInterface): Promise<string> {
  const shown = await script($, 'board.ts', ['show'], '')
  if (shown.exitCode !== 0) return shown.stderr
  let tasks: Array<{ id: string; state: string; backend: string }>
  try {
    tasks = (JSON.parse(shown.stdout) as BfwBoardView).tasks
  } catch {
    return `could not read the board: ${shown.stdout.slice(0, 200)}`
  }
  const lines: string[] = []
  for (const t of tasks.filter(x => x.state === 'running' && (x.backend === 'local' || x.backend === 'cloud'))) {
    lines.push(await say($, 'driver.ts', ['stop', t.id], ''))
  }
  lines.push(await say($, 'ledger.ts', ['cleanup'], ''))
  return lines.join('\n')
}

// Reads board.json into the pane's view. A failure (the board mid-write, the session ending)
// waits for the next tick.
async function refresh($: EngineInterface): Promise<void> {
  try {
    await refreshNow($)
  } catch {
    // next tick
  }
}

async function refreshNow($: EngineInterface): Promise<void> {
  const dir = await runDir($)
  const file = dir === undefined ? undefined : `${dir}/board.json`
  const view = dir !== undefined && file !== undefined && (await $.fs.exists(file)) ? await viewOf($, dir, JSON.parse(await $.fs.read(file))) : null
  const before = await read($, board)
  if (JSON.stringify(before) !== JSON.stringify(view)) await update($, board, () => view)
}

// The board without those signs when they can't be read: the tasks matter more.
async function viewOf($: EngineInterface, dir: string, raw: RawBoard): Promise<BfwBoardView> {
  try {
    return await withSigns($, dir, raw)
  } catch {
    return toView(raw)
  }
}

// The board's view with the signs of a worker that is stuck: how long a local worker's log has been
// still, and what each runner has had since when. A runner's session can't be read from here, so
// this says only that it is worth a look.
async function withSigns($: EngineInterface, dir: string, raw: RawBoard): Promise<BfwBoardView> {
  const view = toView(raw)
  const now = await $.clock.now()
  const tasks = Array.isArray(raw.tasks) ? raw.tasks : []
  for (const [i, t] of tasks.entries()) {
    const shown = view.tasks[i]
    if (shown === undefined || shown.state !== 'running' || shown.backend !== 'local') continue
    const log = `${dir}/workers/${shown.id}${typeof t.attempts === 'number' && t.attempts > 0 ? `.a${t.attempts}` : ''}${shown.rounds > 0 ? `.r${shown.rounds}` : ''}.jsonl`
    if (!(await $.fs.exists(log))) continue
    const still = now - (await $.fs.stat(log)).mtimeMs
    if (still >= QUIET) shown.quiet = `quiet for ${minutes(still)}`
  }
  const file = `${dir}/runners.json`
  if (await $.fs.exists(file)) view.runners = runnerViews(JSON.parse(await $.fs.read(file)), tasks, now)
  return view
}

type RawTask = Partial<BfwBoardView['tasks'][number]> & { attempts?: unknown; worker?: unknown; started_at?: unknown }
type RawBoard = Partial<Omit<BfwBoardView, 'tasks'>> & { tasks?: RawTask[] }

function runnerViews(r: { names?: unknown; sessions?: Record<string, unknown> }, tasks: RawTask[], now: number): BfwRunnerView[] {
  return (Array.isArray(r.names) ? r.names : []).map(n => {
    const name = String(n)
    const session = r.sessions?.[name]
    const url = typeof session === 'string' && /^(session_|cse_)[\w-]+$/.test(session) ? `https://claude.ai/code/${session}` : undefined
    const mine = tasks.filter(t => t.worker === `runner:${name}`)
    const t = mine.find(x => x.state === 'running')
    if (t === undefined) return { name, url, doing: url === undefined ? 'no session' : 'idle', look: false }
    const since = Date.parse(String(t.started_at))
    if (Number.isNaN(since)) return { name, url, doing: String(t.id), look: false }
    return { name, url, doing: `${String(t.id)} for ${minutes(now - since)}`, look: now - since >= (mine.length > 1 ? LONG : FIRST) }
  })
}

function minutes(ms: number): string {
  return `${Math.floor(ms / MIN)} min`
}

// The board as the pane draws it, each field coerced: a board.json some other version wrote, or
// one edited by hand, still draws.
function toView(b: RawBoard): BfwBoardView {
  const money = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  return {
    run: String(b.run ?? '?'),
    cost_usd: money(b.cost_usd),
    budget_usd: typeof b.budget_usd === 'number' ? b.budget_usd : undefined,
    paused: b.paused === true,
    tasks: (Array.isArray(b.tasks) ? b.tasks : []).map(t => ({
      id: String(t.id),
      state: String(t.state),
      backend: String(t.backend ?? 'local'),
      rounds: money(t.rounds),
      cost_usd: money(t.cost_usd),
      title: String(t.title ?? ''),
      reason: t.reason === undefined ? undefined : String(t.reason),
    })),
  }
}

async function logGuard($: EngineInterface, dir: string, tool: string, why: string): Promise<void> {
  const file = `${dir}/guard.jsonl`
  const before = (await $.fs.exists(file)) ? await $.fs.read(file) : ''
  const sep = before === '' || before.endsWith('\n') ? '' : '\n'
  await $.fs.write(file, `${before}${sep}${JSON.stringify({ at: new Date().toISOString(), tool, denied: why })}\n`)
}
