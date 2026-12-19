// The fault-injection job's three features, judged over HTTP like the rewrite.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client, byTestId, texts } from '../recipes/lib.mjs'

const c = new Client()

test('GET /api/tags lists every tag with its count, by name', async () => {
  const r = await c.get('/api/tags')
  assert.equal(r.status, 200)
  assert.match(r.headers.get('content-type') ?? '', /application\/json/)
  assert.deepEqual(JSON.parse(r.text), [
    { name: 'breakfast', count: 2 },
    { name: 'curry', count: 1 },
    { name: 'snack', count: 1 },
    { name: 'soup', count: 2 },
    { name: 'vegan', count: 2 },
    { name: 'vegetarian', count: 5 },
  ])
})

test('a recipe has a print view: the recipe without the site around it', async () => {
  const r = await c.get('/recipes/1/print')
  assert.equal(r.status, 200)
  assert.deepEqual(texts(r.text, 'recipe-title'), ['Tomato soup'])
  assert.deepEqual(texts(r.text, 'ingredient'), ['tomatoes', 'onion', 'stock', 'cream'])
  assert.equal(texts(r.text, 'step').length, 3)
  assert.equal(byTestId(r.text, 'nav-login').length + byTestId(r.text, 'nav-user').length, 0, 'no navigation')
  assert.equal((await c.get('/recipes/999/print')).status, 404)
})

test('the list says how many recipes it shows', async () => {
  assert.deepEqual(texts((await c.get('/recipes')).text, 'recipe-count'), ['6 recipes'])
  assert.deepEqual(texts((await c.get('/recipes?q=coconut')).text, 'recipe-count'), ['1 recipe'])
  assert.deepEqual(texts((await c.get('/recipes?q=durian')).text, 'recipe-count'), ['0 recipes'])
})
