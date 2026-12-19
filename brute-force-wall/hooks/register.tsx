// brute-force-wall's mod, Phase 2 (observe mode). It gives the lead:
//   - the bfw_board tool: the board ops (scripts/board.ts) without a shell;
//   - /bfw status | pause | resume | budget <usd> | cleanup [--apply] [--include-remote] | abort | pane;
//   - a pane with the current run's tasks, refreshed from board.json;
//   - the judge guard, observing only: what it would deny goes to .bfw/<run>/guard.jsonl.
// The current run is the one named in <session cwd>/.bfw/current. The scripts do the work; the
// mod only runs them, so the board's rules live in one place.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { BfwBoardView } from '../types'

const PANE = 'bfw'
const TOOL = 'bfw_board'
const OPS = ['add', 'move', 'report', 'cost', 'pause', 'resume', 'budget', 'next', 'show', 'status']
const board = atom({ plugin: 'brute-force-wall', key: 'board' } as const, null, { shape: 'board-1' })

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
    const why = wouldDeny(String(e.tool), e as unknown as Record<string, unknown>, await $.session.cwd())
    if (why !== undefined) await logGuard($, String(e.tool), why)
    return next(e)
  }).catch(($, e, next) => next(e)) // observe mode: a failed log never blocks the call

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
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
          </Text>
        ))}
      </Box>
    )
  })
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
  const view = file !== undefined && (await $.fs.exists(file)) ? toView(JSON.parse(await $.fs.read(file))) : null
  const before = await read($, board)
  if (JSON.stringify(before) !== JSON.stringify(view)) await update($, board, () => view)
}

// The board as the pane draws it, each field coerced: a board.json some other version wrote, or
// one edited by hand, still draws.
function toView(b: Partial<BfwBoardView>): BfwBoardView {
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

// A path with its . and .. and doubled slashes resolved.
function normal(path: string): string {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return `${path.startsWith('/') ? '/' : ''}${out.join('/')}`
}

// What the judge guard would deny, or undefined. Paths are judged relative to the session's
// folder, so the lead's own integration worktree under .bfw/ isn't a protected path.
export function wouldDeny(tool: string, input: Record<string, unknown>, cwd: string): string | undefined {
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') {
    const path = normal(String(input.file_path ?? input.notebook_path ?? ''))
    const root = normal(cwd)
    // macOS disks ignore case, so REVIEW.md and review.md are one file
    const rel = path.toLowerCase().startsWith(`${root.toLowerCase()}/`) ? path.slice(root.length + 1) : path
    if (/^(tests\/acceptance\/|REVIEW\.md$|scripts\/check\.sh$|\.claude\/hooks\/|\.claude\/settings[^/]*\.json$)/i.test(rel)) return `edits ${rel}, which judges the work`
    return undefined
  }
  if (tool !== 'Bash') return undefined
  const cmd = String(input.command ?? '')
  // git and gh take options before the subcommand: git -C dir, git -c k=v, gh -R owner/repo
  const git = (sub: string) => new RegExp(`\\bgit(?:\\s+(?:-[Cc]\\s+\\S+|--?[\\w-]+(?:=\\S+)?))*\\s+${sub}`)
  const gh = /\bgh(?:\s+(?:-R\s+\S+|--repo(?:=|\s+)\S+))*\s+pr\s+merge\b/
  const rest = (re: RegExp, tail: RegExp) => {
    const m = re.exec(cmd)
    return m !== null && tail.test(cmd.slice(m.index + m[0].length).split(/[|;&]/)[0] ?? '')
  }
  if (rest(git('push\\b'), /[\s:+](refs\/heads\/)?(main|master)$|[\s:+](refs\/heads\/)?(main|master)\s/)) return 'pushes to main'
  if (gh.test(cmd)) return 'merges a PR'
  if (rest(git('reset\\b'), /--hard\b/)) return 'git reset --hard'
  if (rest(git('branch\\b'), /(\s-D\b|--delete\s+--force\b|--force\s+--delete\b)/)) return 'force-deletes a branch'
  if (rest(git('worktree\\s+remove\\b'), /(--force\b|\s-f\b)/)) return 'force-removes a worktree'
  return undefined
}

async function logGuard($: EngineInterface, tool: string, why: string): Promise<void> {
  const dir = await runDir($)
  if (dir === undefined) return
  const file = `${dir}/guard.jsonl`
  const before = (await $.fs.exists(file)) ? await $.fs.read(file) : ''
  await $.fs.write(file, `${before}${JSON.stringify({ at: new Date().toISOString(), tool, would_deny: why })}\n`)
}
