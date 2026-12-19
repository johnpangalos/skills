// The mod's tests: `claude plugin test brute-force-wall`. Each hook a test registers with `on`
// stands for the engine beneath the mod: the files, processes and session it reaches.
import type { CommandRunInput, On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { wouldDeny } from './register'

const CWD = '/repo'
const BOARD = {
  run: 'r1',
  spec: { goal: 'g', done: [], out_of_scope: [] },
  concurrency: 3,
  paused: false,
  cost_usd: 1.5,
  budget_usd: 10,
  tasks: [
    { id: 'auth', title: 'auth', state: 'running', backend: 'local', rounds: 0, cost_usd: 1.25 },
    { id: 'docs', title: 'docs', state: 'blocked', backend: 'local', rounds: 1, cost_usd: 0.25, reason: 'needs a key' },
  ],
}

// A repo with a current run r1: its files in memory, and every script run recorded.
function engine(on: On, { run = true } = {}) {
  const files: Record<string, string> = run ? { [`${CWD}/.bfw/current`]: 'r1\n', [`${CWD}/.bfw/r1/board.json`]: JSON.stringify(BOARD) } : {}
  const runs: Array<{ argv: readonly string[]; stdin?: string }> = []
  on('session.cwd', () => ({ value: CWD }))
  on('fs.exists', (_, e) => ({ value: (e as { path: string }).path in files }))
  on('fs.read', (_, e) => ({ value: files[(e as { path: string }).path] ?? '' }))
  on('fs.write', (_, e) => {
    const w = e as { path: string; text: string }
    files[w.path] = w.text
    return { value: undefined }
  })
  on('process.run', (_, e) => {
    const r = e as { argv: readonly string[]; init?: { stdin?: string } }
    runs.push({ argv: r.argv, stdin: r.init?.stdin })
    // board.ts show prints the board; everything else says what ran
    const stdout = r.argv[2] === 'show' ? (files[`${CWD}/.bfw/r1/board.json`] ?? '') : `ran ${String(r.argv[1]).split('/').pop()} ${r.argv[2]}\n`
    return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('command.register', (_, e) => ({ value: { command: (e as { name: string }).name } }))
  on('tool.register', (_, e) => ({ value: { tool: (e as { name: string }).name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return { files, runs }
}

// The engine stamps where a command came from and where its answer shows; a test needn't.
function bfw(args: string): CommandRunInput {
  return { command: 'bfw', args } as CommandRunInput
}

test('the guard judges what it would deny, relative to the session folder', () => {
  const cases: Array<[string, Record<string, unknown>, boolean]> = [
    ['Edit', { file_path: '/repo/tests/acceptance/a.test.ts' }, true],
    ['Write', { file_path: '/repo/REVIEW.md' }, true],
    ['Edit', { file_path: '/repo/scripts/check.sh' }, true],
    ['Write', { file_path: '/repo/.claude/settings.local.json' }, true],
    ['Edit', { file_path: '/repo/.claude/hooks/bfw-stop.sh' }, true],
    ['Edit', { file_path: '/repo/.bfw/r1/worktrees/_integration/tests/acceptance/a.test.ts' }, false],
    ['Edit', { file_path: '/repo/src/tests/acceptance.ts' }, false],
    ['Bash', { command: 'git push origin main' }, true],
    ['Bash', { command: 'git push origin bfw/r1/main' }, false],
    ['Bash', { command: 'git push origin HEAD:main' }, true],
    ['Bash', { command: 'git push -f origin master' }, true],
    ['Bash', { command: 'git push origin bfw/r1/auth' }, false],
    ['Bash', { command: 'gh pr merge 12 --squash' }, true],
    ['Bash', { command: 'git reset --hard HEAD~1' }, true],
    ['Bash', { command: 'git branch -D bfw/r1/x' }, true],
    ['Bash', { command: 'git branch -d bfw/r1/x' }, false],
    ['Bash', { command: 'git worktree remove --force .bfw/r1/worktrees/a' }, true],
    ['Bash', { command: 'git worktree remove .bfw/r1/worktrees/a' }, false],
    ['Read', { file_path: '/repo/REVIEW.md' }, false],
    ['Edit', { file_path: '/repo/src/../tests/acceptance/a.ts' }, true],
    ['Edit', { file_path: '/repo/./tests/acceptance/a.ts' }, true],
    ['Edit', { file_path: '/repo//tests/acceptance/a.ts' }, true],
    ['Write', { file_path: '/repo/review.md' }, true],
    ['Edit', { file_path: '/repo/tests/acceptance/../../src/a.ts' }, false],
    ['Bash', { command: 'git -C x push origin main' }, true],
    ['Bash', { command: 'git -C x reset --hard' }, true],
    ['Bash', { command: 'git --no-pager -c a=b branch -D bfw/r1/x' }, true],
    ['Bash', { command: 'gh -R owner/repo pr merge 12' }, true],
    ['Bash', { command: 'gh --repo owner/repo pr merge 12' }, true],
  ]
  for (const [tool, input, denied] of cases) {
    expect([tool, input, wouldDeny(tool, input, CWD) !== undefined]).toEqual([tool, input, denied])
  }
})

test('a call the guard would deny is logged and still runs (observe mode)', async ($, on) => {
  const { files } = engine(on)
  on('tool.call', () => ({ result: { stdout: '' } }))
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  const ran = await $.tool.call({ tool: 'Bash', command: 'git reset --hard HEAD' })
  expect(ran.deny).toBeUndefined()
  const log = files[`${CWD}/.bfw/r1/guard.jsonl`] ?? ''
  expect(log).toContain('git reset --hard')
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(files[`${CWD}/.bfw/r1/guard.jsonl`]?.trim().split('\n').length).toBe(1)
})

test('/bfw runs the board script for the current run, and says so when there is none', async ($, on) => {
  const { runs } = engine(on)
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  const status = await $.command.run(bfw('status'))
  expect(status.text).toContain('ran board.ts')
  await $.command.run(bfw('budget 25'))
  const budget = runs.find(r => r.argv.includes('budget'))
  expect(budget?.argv).toContain('/repo/.bfw/r1')
  expect(JSON.parse(budget?.stdin ?? '{}')).toEqual({ usd: 25 })
  expect((await $.command.run(bfw('budget lots'))).text).toContain('Usage')
  expect((await $.command.run(bfw('budget 0x10'))).text).toContain('Usage')
  expect((await $.command.run(bfw('budget 1e3'))).text).toContain('Usage')
  await $.command.run(bfw('cleanup'))
  expect(runs.some(r => r.argv.some(a => a.endsWith('ledger.ts')) && !r.argv.includes('--apply'))).toBe(true)
  await $.command.run(bfw('cleanup --apply --include-remote'))
  expect(runs.some(r => r.argv.includes('--apply') && r.argv.includes('--include-remote'))).toBe(true)
  expect((await $.command.run(bfw('cleanup --force'))).text).toContain('Usage')
})

test('/bfw with no current run says so and runs nothing', async ($, on) => {
  const { runs } = engine(on, { run: false })
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  expect((await $.command.run(bfw('status'))).text).toContain('No brute-force-wall run')
  expect(runs.length).toBe(0)
})

test('the pane shows the run, its cost against the budget, and each task', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: CWD, surface: 'desktop', isInteractive: true })
  await $.command.run(bfw('status')) // refreshes the board view
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'brute-force-wall',
      component: 'Pane',
      requestId: 'bfw',
      surface,
      props: { title: 'brute-force-wall', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
    })
    expect((await ui.find({ type: 'Text', text: /r1/ }))?.text).toContain('$1.50 of $10')
    expect((await ui.find({ type: 'Text', text: /docs/ }))?.text).toContain('needs a key')
    await ui.unmount()
  }
})

test('bfw_board runs the op for the current run and refuses an unknown op', async ($, on) => {
  const { runs } = engine(on)
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  const ran = await $.tool.call({ tool: 'mcp__brute-force-wall__bfw_board', op: 'move', input: { id: 'auth', to: 'blocked', reason: 'x' } })
  expect(ran.deny).toBeUndefined()
  const move = runs.find(r => r.argv.includes('move'))
  expect(move?.argv).toContain('/repo/.bfw/r1')
  expect(JSON.parse(move?.stdin ?? '{}')).toEqual({ id: 'auth', to: 'blocked', reason: 'x' })
  const bad = await $.tool.call({ tool: 'mcp__brute-force-wall__bfw_board', op: 'init', input: {} })
  expect(String(bad.deny ?? bad.text ?? '')).toContain('op must be one of')
})

test('the pane draws a board with fields missing or of the wrong type', async ($, on) => {
  const { files } = engine(on)
  files[`${CWD}/.bfw/r1/board.json`] = JSON.stringify({ run: 'r1', paused: false, tasks: [{ id: 'x', state: 'todo', reason: 42 }] })
  await $.session.start({ cwd: CWD, surface: 'desktop', isInteractive: true })
  await $.command.run(bfw('status'))
  const ui = await $.ui.mount({
    plugin: 'brute-force-wall',
    component: 'Pane',
    requestId: 'bfw',
    surface: 'desktop',
    props: { title: 'brute-force-wall', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  })
  expect((await ui.find({ type: 'Text', text: /r1/ }))?.text).toContain('$0.00')
  expect((await ui.find({ type: 'Text', text: /x ·/ }))?.text).toContain('42')
  await ui.unmount()
})

test('/bfw abort says so when the board script answers with something that is not JSON', async ($, on) => {
  const { files } = engine(on)
  files[`${CWD}/.bfw/r1/board.json`] = 'not json'
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  expect((await $.command.run(bfw('abort'))).text).toContain('could not read the board')
})

test('/bfw abort stops running local and cloud tasks, then shows the cleanup dry run', async ($, on) => {
  const { files, runs } = engine(on)
  files[`${CWD}/.bfw/r1/board.json`] = JSON.stringify({ ...BOARD, tasks: [
    { id: 'l', state: 'running', backend: 'local' },
    { id: 'c', state: 'running', backend: 'cloud' },
    { id: 's', state: 'running', backend: 'subagent' },
    { id: 'd', state: 'merged', backend: 'local' },
  ] })
  await $.session.start({ cwd: CWD, surface: 'terminal', isInteractive: true })
  await $.command.run(bfw('abort'))
  const stops = runs.filter(r => r.argv.includes('stop')).map(r => r.argv[3])
  expect(stops).toEqual(['l', 'c'])
  expect(runs.some(r => r.argv.some(a => a.endsWith('ledger.ts')) && r.argv.includes('cleanup') && !r.argv.includes('--apply'))).toBe(true)
})
