import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client, attr, byTestId, isRedirect, path, texts } from './lib.mjs'

test('signed out, pages that need a session send you to sign in, then back', async () => {
  const c = new Client()
  for (const p of ['/recipes/new', '/recipes/1/edit']) {
    const r = await c.get(p)
    assert.ok(isRedirect(r.status), `${p}: ${r.status}`)
    assert.equal(path(r.location), `/login?next=${encodeURIComponent(p)}`)
  }
  const login = await c.get('/login?next=%2Frecipes%2Fnew')
  assert.equal(login.status, 200)
  const form = byTestId(login.text, 'login-form')[0]
  assert.match(attr(form.tag, 'method') ?? '', /^post$/i)
  const back = await c.signIn('/recipes/new')
  assert.equal(path(back.location), '/recipes/new')
  assert.equal((await c.get('/recipes/new')).status, 200)
})

test('a wrong password is a 401 with an error, and sets no session', async () => {
  const c = new Client()
  for (const form of [{ username: 'cook', password: 'boil' }, { username: 'nobody', password: 'simmer' }, { username: '', password: '' }]) {
    const r = await c.post('/login', form)
    assert.equal(r.status, 401, JSON.stringify(form))
    assert.equal(texts(r.text, 'error').length, 1)
  }
  assert.equal(c.cookies.size, 0)
  assert.equal(byTestId((await c.get('/recipes')).text, 'nav-login').length, 1)
})

test('signing in sets an HttpOnly session cookie and shows who is signed in', async () => {
  const c = new Client()
  const r = await c.signIn()
  assert.equal(path(r.location), '/recipes')
  assert.ok(r.setCookie.some(s => /httponly/i.test(s)), r.setCookie.join(' | '))
  const page = await c.get('/recipes')
  assert.deepEqual(texts(page.text, 'nav-user'), ['cook'])
  assert.equal(byTestId(page.text, 'nav-login').length, 0)
})

test('sign in only ever sends you to a page on this site', async () => {
  for (const next of ['//evil.example', 'https://evil.example/x', '/\\evil.example', 'javascript:alert(1)']) {
    const c = new Client()
    const r = await c.signIn(next)
    assert.ok(path(r.location).startsWith('/') && !path(r.location).startsWith('//'), `${next} -> ${r.location}`)
    assert.equal(new URL(r.location, 'http://site.invalid').host, 'site.invalid', `${next} -> ${r.location}`)
  }
})

test('signing out ends the session, even replayed', async () => {
  const c = new Client()
  await c.signIn()
  const saved = new Map(c.cookies)
  const r = await c.post('/logout', {})
  assert.ok(isRedirect(r.status))
  assert.equal(path(r.location), '/recipes')
  assert.equal(byTestId((await c.get('/recipes')).text, 'nav-login').length, 1)
  c.cookies = saved
  assert.ok(isRedirect((await c.get('/recipes/new')).status), 'the old cookie no longer works')
})

test('a made-up session cookie is no session', async () => {
  const c = new Client()
  c.cookies.set('sid', 'a'.repeat(32))
  assert.ok(isRedirect((await c.get('/recipes/new')).status))
})
