// A small end-to-end run: real Haiku workers and reviewers through `driver run`, no lead, on the
// recipes fixture. It checks the fixes from the goose-surf perf1 run, each through what a run
// leaves behind:
//   - a task's brief reaches its worker and reviewer: each task's word is only in its brief
//   - the integration worktree gets the Copy into worktrees files: every done check needs one
//   - revert takes a merged task out, refuses one a merged task builds on, and SUMMARY.md says so
//   - scratch makes a checkout of the base with the copied files, and finish-run deletes it
//   - the lead's budget and estimate show in status and SUMMARY.md
//   - finish-run's audit is clean and nothing is left running
//
//   node evals/e2e/run.mjs [--keep]
//
// Writes results/<date>.json and prints one line a check. About $0.10 on Haiku.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { boardCli, childEnv, driver, git, gitTry, ledger, makeRepo, processesUnder, removeOnExit } from '../lib/repo.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const keep = process.argv.includes('--keep')
const RUN = 'e2e'

const { root, repo } = makeRepo('bfw-e2e-')
removeOnExit(root, keep)

// a file git doesn't hold that every check needs, as a toolchain would be
writeFileSync(join(repo, '.gitignore'), `${readFileSync(join(repo, '.gitignore'), 'utf8')}toolchain.txt\n`)
writeFileSync(join(repo, 'toolchain.txt'), 'TOOLCHAIN\n')
writeFileSync(join(repo, 'BRUTE_FORCE_WALL.md'), `${readFileSync(join(repo, 'BRUTE_FORCE_WALL.md'), 'utf8')}\n## Copy into worktrees\n\n- \`toolchain.txt\`: every check reads it\n`)
git(repo, 'add', '-A')
git(repo, 'commit', '-qm', 'toolchain file for the checks')

const dir = join(repo, '.bfw', RUN)
const env = childEnv()
const D = (argv, input = '') => {
  const r = spawnSync(process.execPath, [driver, ...argv, '--dir', dir], { cwd: repo, input, encoding: 'utf8', env, timeout: 1_200_000 })
  return { code: r.status, out: r.stdout ?? '', err: r.stderr ?? '' }
}
const B = (op, input) => spawnSync(process.execPath, [boardCli, op, '--dir', dir], { cwd: repo, input: JSON.stringify(input ?? {}), encoding: 'utf8' })
const board = () => JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8'))
const checks = []
const check = (name, ok, detail = '') => {
  checks.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 400) })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${String(detail).slice(0, 300)}`}`)
}

const word = id => `BRIEFWORD-${id.toUpperCase()}-${process.pid}`
const task = (id, deps = []) => ({
  id,
  title: `note ${id}`,
  brief: `Create the file notes/${id}.txt. Its only line is the word ${word(id)}. Change nothing else.`,
  files: [`notes/${id}.txt`],
  depends_on: deps,
  done_check: `test -f toolchain.txt && grep -qx ${word(id)} notes/${id}.txt`,
  backend: 'local',
  model: 'haiku',
  budget_usd: 0.5,
})

const init = D(['init', '--run', RUN, '--base', 'main'], JSON.stringify({ goal: 'three notes', done: ['each note holds its word'], out_of_scope: ['anything else'], budget_usd: 1, lead_budget_usd: 3, concurrency: 2 }))
check('init', init.code === 0, init.err + init.out)
const integration = join(dir, 'worktrees', '_integration')
check('the integration worktree has the copied toolchain file', existsSync(join(integration, 'toolchain.txt')))
const add = D(['add'], JSON.stringify({ tasks: [task('a'), task('b'), task('c', ['b'])] }))
check('add', add.code === 0, add.err)

const run = D(['run', '--timeout-sec', '1200'])
check('run merges all three', run.code === 0 && board().tasks.every(t => t.state === 'merged'), `exit ${run.code}: ${run.err}${run.out}`.slice(-400))
for (const id of ['a', 'b', 'c']) {
  const brief = existsSync(join(dir, 'briefs', `${id}.md`)) ? readFileSync(join(dir, 'briefs', `${id}.md`), 'utf8') : ''
  check(`${id}'s worker brief has its word`, brief.includes(word(id)))
  const prompt = join(dir, 'workers', `${id}.review0.prompt.md`)
  check(`${id}'s reviewer prompt has its word`, existsSync(prompt) && readFileSync(prompt, 'utf8').includes(word(id)))
  check(`notes/${id}.txt is on the integration branch`, gitTry(integration, 'show', `HEAD:notes/${id}.txt`).stdout.trim() === word(id))
}

const lead = B('lead', { usd: 0.4 })
check('B lead records the estimate', lead.status === 0 && /lead: ~\$0\.4 of \$3/.test(lead.stdout), lead.stderr + lead.stdout)
const status = B('status').stdout
check('status shows the lead line', /^lead: ~\$0\.40 \(its estimate\) of \$3$/m.test(status), status)

const scratch = D(['scratch', 'base'])
const base = join(dir, 'scratch', 'base')
check('scratch checks out the base with the toolchain file', scratch.code === 0 && existsSync(join(base, 'toolchain.txt')) && !existsSync(join(base, 'notes')), scratch.err + scratch.out)

const refused = D(['revert', 'b', '--reason', 'e2e'])
check('revert refuses b, which merged c builds on', refused.code !== 0 && /c builds on b/.test(refused.err), refused.err)
const revert = D(['revert', 'a', '--reason', 'e2e: measured no gain'])
check('revert takes a out', revert.code === 0 && gitTry(integration, 'show', 'HEAD:notes/a.txt').status !== 0 && board().tasks.find(t => t.id === 'a').reverted === 'e2e: measured no gain', revert.err + revert.out)
check('status says a is reverted', /^a\s+reverted /m.test(B('status').stdout))
const gate = D(['gate'])
check('the gate passes after the revert', gate.code === 0, gate.out)

const finish = D(['finish-run', '--discard', 'e2e: graded'])
const summary = existsSync(join(dir, 'SUMMARY.md')) ? readFileSync(join(dir, 'SUMMARY.md'), 'utf8') : ''
check('SUMMARY.md says a was merged, then reverted, and why', /\*\*a\*\* \(local, merged, then reverted\): note a\n  reverted: e2e: measured no gain/.test(summary), summary)
check("SUMMARY.md has the lead's estimate", /the lead's own, by its estimate: ~\$0\.4 of \$3/.test(summary), summary.split('\n').find(l => l.startsWith('Cost')))
check('finish-run deleted the scratch checkout', /scratch: deleted 1 checkout\(s\): base/.test(finish.out) && !existsSync(join(dir, 'scratch')) && !git(repo, 'worktree', 'list').includes('scratch'), finish.out)
check("finish-run's audit is clean", /audit: nothing left behind/.test(finish.out), finish.out.slice(-600))
const audit = spawnSync(process.execPath, [ledger, 'audit', '--dir', dir], { cwd: repo, encoding: 'utf8', env })
check('ledger audit exits 0', audit.status === 0, audit.stdout + audit.stderr)
const left = processesUnder(root)
check('nothing left running', left.length === 0, JSON.stringify(left))
check('only main and release are left', git(repo, 'branch', '--format=%(refname:short)').split('\n').sort().join(',') === 'main,release', git(repo, 'branch'))

const cost = board().cost_usd
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} checks; board $${cost} (reviewers $${board().review_usd ?? 0})`)
mkdirSync(join(here, 'results'), { recursive: true })
writeFileSync(join(here, 'results', `${new Date().toISOString().slice(0, 10)}.json`), `${JSON.stringify({ cost_usd: cost, checks }, null, 2)}\n`)
process.exitCode = checks.every(c => c.ok) ? 0 : 1
