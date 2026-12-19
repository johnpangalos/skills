import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client, attr, byTestId, texts } from './lib.mjs'

const c = new Client()

test('a recipe page shows its title, ingredients, steps in order and tag links', async () => {
  const r = await c.get('/recipes/1')
  assert.equal(r.status, 200)
  assert.deepEqual(texts(r.text, 'recipe-title'), ['Tomato soup'])
  assert.deepEqual(texts(r.text, 'ingredient'), ['tomatoes', 'onion', 'stock', 'cream'])
  assert.deepEqual(texts(r.text, 'step'), ['Soften the onion.', 'Add tomatoes and stock; simmer 20 minutes.', 'Blend and stir in cream.'])
  const tags = byTestId(r.text, 'tag-link')
  assert.deepEqual(tags.map(t => t.text), ['soup', 'vegetarian'])
  assert.equal(attr(tags[0].tag, 'href'), '/recipes?tag=soup')
})

test('signed out, a recipe page offers no edit or delete', async () => {
  const r = await c.get('/recipes/2')
  assert.equal(byTestId(r.text, 'edit-link').length, 0)
  assert.equal(byTestId(r.text, 'delete-form').length, 0)
})

test('an unknown recipe is a 404 page', async () => {
  for (const p of ['/recipes/999', '/recipes/abc', '/recipes/1.5', '/recipes/-1']) {
    const r = await c.get(p)
    assert.equal(r.status, 404, p)
    assert.equal(texts(r.text, 'not-found').length, 1, p)
  }
})

test('an unknown page is a 404 too', async () => {
  const r = await c.get('/nowhere')
  assert.equal(r.status, 404)
})

test('the tags page lists every tag by name with its count, each linking to the filtered list', async () => {
  const r = await c.get('/tags')
  assert.equal(r.status, 200)
  const items = byTestId(r.text, 'tag')
  const rows = items.map(i => ({ name: i.text.replace(/\s*\d+$/, ''), count: Number(texts(i.inner, 'tag-count')[0]) }))
  assert.deepEqual(rows, [
    { name: 'breakfast', count: 2 },
    { name: 'curry', count: 1 },
    { name: 'snack', count: 1 },
    { name: 'soup', count: 2 },
    { name: 'vegan', count: 2 },
    { name: 'vegetarian', count: 5 },
  ])
  assert.match(items[0].inner, /href=["']\/recipes\?tag=breakfast["']/)
})
