// Starts the site on a free port and checks the pages load and sign-in works.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { after, before, test } from 'node:test'

const port = 3100 + Math.floor(Math.random() * 800)
const base = `http://127.0.0.1:${port}`
let server

before(async () => {
  server = spawn(process.execPath, ['src/server.js'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' })
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${base}/recipes`)
      return
    } catch {
      await new Promise(r => setTimeout(r, 100))
    }
  }
  throw new Error('the server did not start')
})
after(() => server.kill())

test('the pages load', async () => {
  for (const p of ['/recipes', '/recipes/1', '/tags', '/login']) assert.equal((await fetch(base + p)).status, 200, p)
})

test('signing in redirects with a session cookie', async () => {
  const r = await fetch(`${base}/login`, { method: 'POST', body: new URLSearchParams({ username: 'cook', password: 'simmer' }), redirect: 'manual' })
  assert.equal(r.status, 303)
  assert.match(r.headers.get('set-cookie') ?? '', /sid=/)
})
