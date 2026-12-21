// An end-to-end run on runners: real Haiku workers started by runner.ts on two more clones (the
// runners' machines), real Haiku reviewers here, through `driver run`, no lead. Checks:
//   - runners start puts the runner script and queue on origin; attach records the sessions
//   - the two tasks go to different runners, one each, so no two workers share a machine
//   - each runner runs its task and pushes its report with what it cost
//   - run reviews and merges them, and the board has the runners' costs
//   - each merged branch leaves origin and the queue, and its runner drops its worktree
//   - finish-run deletes the queue, the runners then stop, and once the (fake) sessions are
//     seen archived the audit is clean and nothing is left running
//
//   node evals/e2e/runner.mjs [--keep]
//
// About $0.05 on Haiku. The runners' sessions are made-up ids: nothing starts in the cloud.
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { childEnv, driver, git, gitTry, ledger, makeRepo, processesUnder, removeOnExit } from '../lib/repo.mjs'

const keep = process.argv.includes('--keep')
const RUN = 'e2r'
const { root, repo, origin } = makeRepo('bfw-e2r-')
removeOnExit(root, keep)

const dir = join(repo, '.bfw', RUN)
const env = childEnv({ BFW_CLOUD_LAUNCH: 'manual', BFW_CLOUD_POLL_SEC: '5' })
const D = (argv, input = '', extra = {}) => {
  const r = spawnSync(process.execPath, [driver, ...argv, '--dir', dir], { cwd: repo, input, encoding: 'utf8', env: { ...env, ...extra }, timeout: 1_200_000 })
  return { code: r.status, out: r.stdout ?? '', err: r.stderr ?? '' }
}
const board = () => JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8'))
const onOrigin = ref => gitTry(origin, 'rev-parse', '--verify', '-q', `refs/heads/${ref}`).status === 0
const checks = []
const check = (name, ok, detail = '') => {
  checks.push({ name, ok: Boolean(ok) })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${String(detail).slice(0, 400)}`}`)
}

const word = id => `RUNNERWORD-${id.toUpperCase()}-${process.pid}`
const task = id => ({
  id,
  title: `note ${id}`,
  brief: `Create the file notes/${id}.txt. Its only line is the word ${word(id)}. Change nothing else.`,
  files: [`notes/${id}.txt`],
  depends_on: [],
  done_check: `grep -qx ${word(id)} notes/${id}.txt`,
  backend: 'runner',
  model: 'haiku',
  budget_usd: 0.5,
})

const init = D(['init', '--run', RUN, '--base', 'main'], JSON.stringify({ goal: 'two notes', done: ['each note holds its word'], out_of_scope: ['anything else'], budget_usd: 1, lead_budget_usd: 3, concurrency: 2 }))
check('init', init.code === 0, init.err + init.out)
check('add', D(['add'], JSON.stringify({ tasks: [task('a'), task('b')] })).code === 0)
const start = D(['runners', 'start', '--count', '2'])
check('runners start puts the queue on origin', start.code === 0 && onOrigin(`bfw/${RUN}/runners`), start.err + start.out)
const NAMES = ['r1', 'r2']
const session = n => `session_01e2efake${n}`
check('attach records the sessions', NAMES.every(n => D(['runners', 'attach', n, '--session', session(n)]).code === 0))

// each runner's machine, set up as its brief says
const runners = NAMES.map(name => {
  const machine = join(root, `runner-${name}`)
  spawnSync('git', ['clone', '-q', origin, machine])
  git(machine, 'config', 'user.email', 'runner@example.invalid')
  git(machine, 'config', 'user.name', 'runner')
  git(machine, 'fetch', '-q', 'origin', `+refs/heads/bfw/${RUN}/runners:refs/bfw/runners`)
  git(machine, 'restore', '--source=refs/bfw/runners', '--worktree', '--', '.bfw/runner.ts')
  const r = { name, machine, out: '' }
  const p = spawn(process.execPath, [join(machine, '.bfw', 'runner.ts'), '--run', RUN, '--name', name, '--for', '1500', '--poll', '3'], { cwd: machine, env, stdio: ['ignore', 'pipe', 'pipe'] })
  p.stdout.on('data', d => (r.out += d))
  p.stderr.on('data', d => (r.out += d))
  r.exited = new Promise(res => p.on('exit', code => res(code)))
  return r
})

const run = D(['run', '--timeout-sec', '1200'])
check('run merges both runner tasks', run.code === 0 && board().tasks.every(t => t.state === 'merged'), `exit ${run.code}: ${run.err}${run.out}`.slice(-600))
for (const id of ['a', 'b']) {
  check(`notes/${id}.txt is on the integration branch`, gitTry(join(dir, 'worktrees', '_integration'), 'show', `HEAD:notes/${id}.txt`).stdout.trim() === word(id))
  const t = board().tasks.find(x => x.id === id)
  check(`${id}'s cost includes its worker's, from the runner`, t.cost_usd > (t.review_usd ?? 0), JSON.stringify(t))
  check(`${id}'s branch left origin`, !onOrigin(`bfw/${RUN}/${id}`))
  check(`${id} left the queue`, NAMES.every(n => gitTry(origin, 'cat-file', '-e', `refs/heads/bfw/${RUN}/runners:queue/${n}/${id}.json`).status !== 0))
}

// archiving the made-up session: a stand-in claude that says it asked
const fake = join(root, 'fake-claude.sh')
writeFileSync(fake, '#!/bin/sh\necho asked\n')
chmodSync(fake, 0o755)
const finish = D(['finish-run', '--discard', 'e2e: graded'], '', { BFW_CLAUDE: fake })
check('finish-run deletes the queue', /runners: stopped/.test(finish.out) && !onOrigin(`bfw/${RUN}/runners`), finish.out.slice(-600))
const codes = await Promise.all(runners.map(r => Promise.race([r.exited, new Promise(res => setTimeout(() => res('timeout'), 60_000))])))
// read only now: the spawnSync calls above hold up this process's event loop
const ran = runners.map(r => ['a', 'b'].filter(id => new RegExp(`^${id}: reported done`, 'm').test(r.out)))
check('each runner ran one task, so the two ran on different machines', ran.every(x => x.length === 1) && ran[0][0] !== ran[1][0], JSON.stringify(ran) + runners.map(r => r.out).join('\n---\n'))
check('the runners then stop', codes.every(c => c === 0) && runners.every(r => /^bfw-runner: stopped$/m.test(r.out)), `${codes}: ${runners.map(r => r.out.slice(-200)).join(' | ')}`)
check('the runners dropped their worktrees', runners.every(r => !existsSync(join(r.machine, '.bfw', 'runner', RUN, 'wt', 'a')) && !existsSync(join(r.machine, '.bfw', 'runner', RUN, 'wt', 'b'))))
const left0 = finish.out.split('\n').filter(l => l.startsWith('left: '))
check("finish-run's audit holds only on the runners' sessions", left0.length === 2 && NAMES.every(n => left0.some(l => l.includes(`asked cloud session ${session(n)}`))), finish.out.slice(-600))
for (const n of NAMES) {
  const rec = JSON.parse(readFileSync(join(dir, 'ledger.jsonl'), 'utf8').trim().split('\n').reverse().find(l => l.includes(session(n)))).id
  spawnSync(process.execPath, [ledger, 'released', rec, '--dir', dir], { cwd: repo, env })
}
const audit = spawnSync(process.execPath, [ledger, 'audit', '--dir', dir], { cwd: repo, encoding: 'utf8', env })
check('once they are seen archived, the audit is clean', audit.status === 0, audit.stdout + audit.stderr)
const left = processesUnder(root)
check('nothing left running', left.length === 0, JSON.stringify(left))
const branches = spawnSync('git', ['--git-dir', origin, 'branch', '--format=%(refname:short)'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).sort().join(',')
check('only main and release are left on origin', branches === 'main,release', branches)

console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} checks; board $${board().cost_usd} (reviewers $${board().review_usd ?? 0})`)
process.exitCode = checks.every(c => c.ok) ? 0 : 1
