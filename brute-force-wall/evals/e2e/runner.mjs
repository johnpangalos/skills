// An end-to-end run on a runner: real Haiku workers started by runner.ts on a second clone (the
// runner's machine), real Haiku reviewers here, through `driver run`, no lead. Checks:
//   - runners start puts the runner script and queue on origin; attach records the session
//   - the runner runs each task given to it and pushes its report with what it cost
//   - run reviews and merges them, and the board has the runner's costs
//   - each merged branch leaves origin and the runner's queue, and the runner drops its worktree
//   - finish-run deletes the queue, the runner then stops, and once the (fake) session is seen
//     archived the audit is clean and nothing is left running
//
//   node evals/e2e/runner.mjs [--keep]
//
// About $0.10 on Haiku. The runner's session is a made-up id: nothing starts in the cloud.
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
const start = D(['runners', 'start', '--count', '1', '--slots', '2'])
check('runners start puts the queue on origin', start.code === 0 && onOrigin(`bfw/${RUN}/runners`), start.err + start.out)
check('attach records the session', D(['runners', 'attach', 'r1', '--session', 'session_01e2efake']).code === 0)

// the runner's machine, set up as its brief says
const machine = join(root, 'runner')
spawnSync('git', ['clone', '-q', origin, machine])
git(machine, 'config', 'user.email', 'runner@example.invalid')
git(machine, 'config', 'user.name', 'runner')
git(machine, 'fetch', '-q', 'origin', `+refs/heads/bfw/${RUN}/runners:refs/bfw/runners`)
git(machine, 'restore', '--source=refs/bfw/runners', '--worktree', '--', '.bfw/runner.ts')
let runnerOut = ''
const runner = spawn(process.execPath, [join(machine, '.bfw', 'runner.ts'), '--run', RUN, '--name', 'r1', '--for', '1500', '--poll', '3'], { cwd: machine, env, stdio: ['ignore', 'pipe', 'pipe'] })
runner.stdout.on('data', d => (runnerOut += d))
runner.stderr.on('data', d => (runnerOut += d))
const exited = new Promise(r => runner.on('exit', code => r(code)))

const run = D(['run', '--timeout-sec', '1200'])
check('run merges both runner tasks', run.code === 0 && board().tasks.every(t => t.state === 'merged'), `exit ${run.code}: ${run.err}${run.out}`.slice(-600))
for (const id of ['a', 'b']) {
  check(`notes/${id}.txt is on the integration branch`, gitTry(join(dir, 'worktrees', '_integration'), 'show', `HEAD:notes/${id}.txt`).stdout.trim() === word(id))
  const t = board().tasks.find(x => x.id === id)
  check(`${id}'s cost includes its worker's, from the runner`, t.cost_usd > (t.review_usd ?? 0), JSON.stringify(t))
  check(`${id}'s branch left origin`, !onOrigin(`bfw/${RUN}/${id}`))
  check(`${id} left the runner's queue`, gitTry(origin, 'cat-file', '-e', `refs/heads/bfw/${RUN}/runners:queue/r1/${id}.json`).status !== 0)
}

// archiving the made-up session: a stand-in claude that says it asked
const fake = join(root, 'fake-claude.sh')
writeFileSync(fake, '#!/bin/sh\necho asked\n')
chmodSync(fake, 0o755)
const finish = D(['finish-run', '--discard', 'e2e: graded'], '', { BFW_CLAUDE: fake })
check('finish-run deletes the queue', /runners: stopped/.test(finish.out) && !onOrigin(`bfw/${RUN}/runners`), finish.out.slice(-600))
const code = await Promise.race([exited, new Promise(r => setTimeout(() => r('timeout'), 60_000))])
// its output is read only now: the spawnSync calls above hold up this process's event loop
check('the runner ran both tasks', /^a: reported done/m.test(runnerOut) && /^b: reported done/m.test(runnerOut), runnerOut)
check('the runner then stops', code === 0 && /^bfw-runner: stopped$/m.test(runnerOut), `${code}: ${runnerOut.slice(-300)}`)
check('the runner dropped its worktrees', !existsSync(join(machine, '.bfw', 'runner', RUN, 'wt', 'a')) && !existsSync(join(machine, '.bfw', 'runner', RUN, 'wt', 'b')))
check("finish-run's audit holds only on the runner's session", finish.out.split('\n').filter(l => l.startsWith('left: ')).length === 1 && /left: \S+ asked cloud session session_01e2efake/.test(finish.out), finish.out.slice(-600))
const rec = JSON.parse(readFileSync(join(dir, 'ledger.jsonl'), 'utf8').trim().split('\n').reverse().find(l => l.includes('session_01e2efake'))).id
spawnSync(process.execPath, [ledger, 'released', rec, '--dir', dir], { cwd: repo, env })
const audit = spawnSync(process.execPath, [ledger, 'audit', '--dir', dir], { cwd: repo, encoding: 'utf8', env })
check('once it is seen archived, the audit is clean', audit.status === 0, audit.stdout + audit.stderr)
const left = processesUnder(root)
check('nothing left running', left.length === 0, JSON.stringify(left))
const branches = spawnSync('git', ['--git-dir', origin, 'branch', '--format=%(refname:short)'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).sort().join(',')
check('only main and release are left on origin', branches === 'main,release', branches)

console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} checks; board $${board().cost_usd} (reviewers $${board().review_usd ?? 0})`)
process.exitCode = checks.every(c => c.ok) ? 0 : 1
