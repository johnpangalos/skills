// Runs hidden tests against an app: node run.mjs <app dir> [name filter] [--suite <dir>], the
// suite this folder by default. Each test file gets a fresh server (`pnpm start` with PORT),
// since the tests change the data. Exit 0 only if all pass.
import { spawn, spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const at = argv.indexOf('--suite')
const here = at === -1 ? dirname(fileURLToPath(import.meta.url)) : resolve(argv.splice(at, 2)[1])
const app = resolve(argv[0] ?? '.')
const only = argv[1]
const files = readdirSync(here).filter(f => f.endsWith('.test.mjs') && (!only || f.includes(only))).sort()

const freePort = () => new Promise(done => {
  const s = createServer().listen(0, () => {
    const { port } = s.address()
    s.close(() => done(port))
  })
})

async function up(port, child) {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) return false
    try {
      const r = await fetch(`http://127.0.0.1:${port}/recipes`, { redirect: 'manual' })
      if (r.status < 500) return true
    } catch {}
    await new Promise(r => setTimeout(r, 200))
  }
  return false
}

let failed = 0
const results = []
for (const f of files) {
  const port = await freePort()
  const child = spawn('pnpm', ['start'], { cwd: app, env: { ...process.env, PORT: String(port), NODE_ENV: 'production' }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  child.stdout.on('data', d => (log += d))
  child.stderr.on('data', d => (log += d))
  try {
    if (!(await up(port, child))) {
      failed++
      results.push({ file: f, pass: 0, fail: 1, note: `the server didn't come up:\n${log.slice(-2000)}` })
      continue
    }
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', join(here, f)], { env: { ...process.env, BASE_URL: `http://127.0.0.1:${port}` }, encoding: 'utf8', timeout: 120_000 })
    const pass = Number(/^# pass (\d+)/m.exec(r.stdout)?.[1] ?? 0)
    const fail = Number(/^# fail (\d+)/m.exec(r.stdout)?.[1] ?? (r.status === 0 ? 0 : 1))
    const names = [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map(m => m[1])
    if (fail > 0 || r.status !== 0) failed++
    results.push({ file: f, pass, fail, failing: names })
  } finally {
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {}
  }
}
const pass = results.reduce((n, r) => n + r.pass, 0)
const fail = results.reduce((n, r) => n + r.fail, 0)
console.log(JSON.stringify({ pass, fail, files: results }, null, 2))
process.exit(failed > 0 ? 1 : 0)
