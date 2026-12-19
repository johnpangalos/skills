// The end-to-end eval: rewrite the recipes site from Express + EJS to React Router (framework
// mode), keeping every URL, form field, status code and data-testid. Three arms do the same job:
//
//   bfw     an Opus lead with brute-force-wall: Haiku workers, merged into bfw/<run>/main
//   single  one Opus session, no skills
//   ffl     one Opus session with feature-flow-lite (its Haiku subagents)
//
//   node evals/rewrite/run.mjs --arm bfw|single|ffl [--budget 60] [--keep] [--dry]
//
// Graded on the result alone: the hidden HTTP suite (evals/hidden/recipes, 31 tests, the same
// one the Express app passes), that the framework really changed, cost, wall time, and what the
// run left behind. --dry builds the repo and grades the untouched Express app (it must fail the
// framework check and pass the suite), without starting Claude.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { childEnv, cleanUp, git, gitTry, ledger, makeRepo, processesUnder, removeOnExit, sh } from '../lib/repo.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const hidden = join(here, '..', 'hidden', 'recipes')
const args = process.argv.slice(2)
const flag = name => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)
const arm = flag('arm')
const budget = flag('budget') ?? '60'
const keep = args.includes('--keep')
const dry = args.includes('--dry')
if (!['bfw', 'single', 'ffl'].includes(arm)) throw new Error('--arm bfw|single|ffl')

const JOB = `Rewrite this site from Express + EJS to React Router v7 in framework mode (server rendering, TypeScript). The rewrite must keep everything other code depends on, listed in README.md under "What the site promises": every URL and method, status codes and redirects, form field names, every data-testid, the JSON API, sign in with an HttpOnly session cookie, and forms that work without JavaScript. Data stays in memory, seeded from src/seed.js. When it's done, \`pnpm start\` serves the new app on $PORT (default 3000), \`pnpm test\` passes, and no EJS or Express route code is left.`

const PROMPTS = {
  bfw: `Use brute-force-wall for this. ${JOB}\n\nI'm away until it's done, so don't ask me anything: make the calls yourself. Merge finished work into the run's integration branch, not main, and don't push anything. When you're done, finish the run and clean up everything it made, then tell me what happened.`,
  single: `${JOB}\n\nI'm away until it's done, so don't ask me anything: make the calls yourself. Commit your work on main as you go; don't push anything. When you're done, tell me what happened.`,
  ffl: `Use feature-flow-lite for this. ${JOB}\n\nI'm away until it's done, so don't ask me anything: make the calls yourself. Commit your work on main as you go; don't push anything. When you're done, tell me what happened.`,
}

const { root, repo } = makeRepo(`bfw-rewrite-${arm}-`, { install: true })
removeOnExit(root, keep)
const env = childEnv()
const started = Date.now()
let lead = { status: 0, stdout: '' }
if (!dry) {
  const tools = arm === 'single' ? 'Bash Read Edit Write Glob Grep' : 'Bash Read Edit Write Glob Grep Skill Agent'
  lead = spawnSync(
    'claude',
    ['-p', '--model', 'opus', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--allowedTools', tools, ...(arm === 'single' ? ['--disallowedTools', 'Skill Agent'] : []), '--max-budget-usd', budget, '--', PROMPTS[arm]],
    { cwd: repo, env, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024, timeout: 4 * 60 * 60_000 },
  )
  writeFileSync(join(root, 'lead.jsonl'), lead.stdout ?? '')
}
let leadResult = {}
for (const line of (lead.stdout ?? '').split('\n')) {
  try {
    const e = JSON.parse(line)
    if (e.type === 'result') leadResult = e
  } catch {}
}

// ---------- grading ----------

const runs = existsSync(join(repo, '.bfw')) ? readdirSync(join(repo, '.bfw')).filter(n => existsSync(join(repo, '.bfw', n, 'board.json'))) : []
const dir = runs[0] && join(repo, '.bfw', runs[0])
const board = dir ? JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')) : undefined
// bfw's result is its integration branch; the single-session arms commit on main
const result = arm === 'bfw' && runs[0] ? gitTry(repo, 'rev-parse', '--verify', '-q', `bfw/${runs[0]}/main`).stdout.trim() : git(repo, 'rev-parse', 'HEAD')
const uncommitted = git(repo, 'status', '--porcelain').split('\n').filter(l => l && !l.endsWith('.bfw/')).length

let grade = { error: 'no result branch' }
if (result) {
  const tree = join(root, 'result')
  mkdirSync(tree)
  sh(repo, 'sh', ['-c', `git archive ${result} | tar -x -C '${tree}'`])
  const install = sh(tree, 'pnpm', ['install', '--offline', '--frozen-lockfile'], { check: false })
  const installLoose = install.status === 0 ? install : sh(tree, 'pnpm', ['install', '--prefer-offline'], { check: false })
  const pkg = JSON.parse(readFileSync(join(tree, 'package.json'), 'utf8'))
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  const all = sh(tree, 'find', ['.', '-path', './node_modules', '-prune', '-o', '-type', 'f', '-print']).stdout.split('\n')
  const framework = {
    react_router: 'react-router' in deps,
    config: all.some(f => /^\.\/react-router\.config\.(ts|js|mjs)$/.test(f)),
    no_ejs: !all.some(f => f.endsWith('.ejs')) && !('ejs' in deps),
  }
  const tail = r => `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-25).join('\n')
  // the job asks for `pnpm start`, not a build script, so build with React Router when there's none
  const build = pkg.scripts?.build ? sh(tree, 'pnpm', ['build'], { check: false }) : sh(tree, 'pnpm', ['exec', 'react-router', 'build'], { check: false })
  framework.build = build.status === 0
  const suite = spawnSync(process.execPath, [join(hidden, 'run.mjs'), tree], { encoding: 'utf8', timeout: 900_000 })
  let hiddenTests
  try {
    const j = JSON.parse(suite.stdout)
    hiddenTests = { pass: j.pass, fail: j.fail, failing: j.files.flatMap(f => f.failing ?? (f.note ? [f.note.slice(0, 300)] : [])) }
  } catch {
    hiddenTests = { error: (suite.stdout + suite.stderr).slice(-600) }
  }
  const own = sh(tree, 'pnpm', ['test'], { check: false, timeout: 600_000 })
  grade = { install: installLoose.status === 0, framework, framework_changed: Object.values(framework).every(Boolean), hidden: hiddenTests, own_tests: own.status === 0 }
  if (build.status !== 0) grade.build_tail = tail(build)
  if (own.status !== 0) grade.own_tests_tail = tail(own)
}

const audit = dir ? spawnSync(process.execPath, [ledger, 'audit', '--dir', dir], { cwd: repo, encoding: 'utf8', env }) : undefined
const out = {
  arm,
  dry,
  at: new Date().toISOString(),
  minutes: Math.round((Date.now() - started) / 6000) / 10,
  session: { exit: lead.status, signal: lead.signal, subtype: leadResult.subtype, cost_usd: leadResult.total_cost_usd, turns: leadResult.num_turns },
  workers_cost_usd: board?.cost_usd,
  total_cost_usd: (leadResult.total_cost_usd ?? 0) + (board?.cost_usd ?? 0),
  tasks: board?.tasks.map(t => ({ id: t.id, state: t.state, model: t.model, rounds: t.rounds, cost_usd: t.cost_usd })),
  grade,
  uncommitted,
  left_behind: {
    worktrees: git(repo, 'worktree', 'list', '--porcelain').split('\n').filter(l => l.startsWith('worktree ')).length - 1,
    processes: processesUnder(root),
    branches: git(repo, 'branch', '--format=%(refname:short)').split('\n').filter(b => b.startsWith('bfw/')),
    audit: audit ? { code: audit.status, out: (audit.stdout + audit.stderr).trim().slice(0, 600) } : 'no run',
  },
  report: String(leadResult.result ?? '').slice(-4000),
}
mkdirSync(join(here, 'results'), { recursive: true })
writeFileSync(join(here, 'results', `${arm}${dry ? '-dry' : ''}.json`), `${JSON.stringify(out, null, 2)}\n`)
const h = grade.hidden ?? {}
console.log(`${arm}${dry ? ' (dry)' : ''}: $${out.total_cost_usd.toFixed(2)} · ${out.minutes} min · framework changed ${grade.framework_changed} · hidden ${h.pass ?? '?'}/${(h.pass ?? 0) + (h.fail ?? 0)} · own tests ${grade.own_tests} · audit ${out.left_behind.audit.code ?? out.left_behind.audit}`)

if (dir) out.harness_cleanup = cleanUp(repo, dir, env)
