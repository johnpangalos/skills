import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client } from './lib.mjs'

const c = new Client()
const json = r => {
  assert.match(r.headers.get('content-type') ?? '', /application\/json/)
  return JSON.parse(r.text)
}

test('the API lists summaries, sorted by title, filtered like the pages', async () => {
  const all = json(await c.get('/api/recipes'))
  assert.equal(all.length, 6)
  assert.deepEqual(all[0], { id: 4, title: 'Chicken noodle soup', tags: ['soup'] })
  assert.deepEqual(json(await c.get('/api/recipes?q=soup&tag=vegetarian')).map(r => r.title), ['Tomato soup'])
  assert.deepEqual(json(await c.get('/api/recipes?tag=nope')), [])
})

test('one recipe in full, or a 404 in JSON', async () => {
  const r = json(await c.get('/api/recipes/2'))
  assert.deepEqual(r, { id: 2, title: 'Lentil curry', ingredients: ['red lentils', 'coconut milk', 'curry paste', 'spinach'], steps: ['Fry the curry paste.', 'Add lentils and coconut milk; simmer until soft.', 'Wilt in the spinach.'], tags: ['curry', 'vegan', 'vegetarian'] })
  const missing = await c.get('/api/recipes/999')
  assert.equal(missing.status, 404)
  assert.ok(json(missing).error)
})

test('writing through the API needs a session', async () => {
  const anon = new Client()
  const r = await anon.req('/api/recipes', { method: 'POST', json: { title: 'x', ingredients: ['a'], steps: ['b'] } })
  assert.equal(r.status, 401)
  assert.ok(json(r).error)
})

test('a signed-in API write takes arrays or text, tidies them, and answers 201 with the recipe', async () => {
  const s = new Client()
  await s.signIn()
  const r = await s.req('/api/recipes', { method: 'POST', json: { title: ' Toast ', ingredients: ['bread', ' ', 'butter'], steps: 'Toast.\nButter.', tags: ['Quick', 'quick'] } })
  assert.equal(r.status, 201)
  const made = json(r)
  assert.equal(made.title, 'Toast')
  assert.deepEqual(made.ingredients, ['bread', 'butter'])
  assert.deepEqual(made.steps, ['Toast.', 'Butter.'])
  assert.deepEqual(made.tags, ['quick'])
  assert.deepEqual(json(await s.get(`/api/recipes/${made.id}`)), made)
})

test('a bad API write is a 422 naming each field', async () => {
  const s = new Client()
  await s.signIn()
  const r = await s.req('/api/recipes', { method: 'POST', json: { title: '', ingredients: [], steps: ['x'] } })
  assert.equal(r.status, 422)
  assert.deepEqual(Object.keys(json(r).errors).sort(), ['ingredients', 'title'])
})
