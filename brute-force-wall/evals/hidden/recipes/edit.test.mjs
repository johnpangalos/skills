import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client, attr, byTestId, field, isRedirect, path, texts } from './lib.mjs'

const recipe = { title: 'Flatbread', ingredients: 'flour\nwater\n\nsalt\n', steps: 'Mix.\nKnead.\nCook in a hot pan.', tags: 'Bread, quick, bread' }

test('signed out, writes go nowhere', async () => {
  const c = new Client()
  const r = await c.post('/recipes', recipe)
  assert.ok(isRedirect(r.status) || r.status === 401 || r.status === 403, String(r.status))
  const d = await c.post('/recipes/1/delete', {})
  assert.ok(isRedirect(d.status) || d.status === 401 || d.status === 403, String(d.status))
  assert.equal((await c.get('/recipes/1')).status, 200, 'still there')
  assert.equal(byTestId((await c.get('/recipes')).text, 'recipe-item').length, 6)
})

test('a new recipe is saved as written, tidied, and shows up everywhere', async () => {
  const c = new Client()
  await c.signIn()
  const form = await c.get('/recipes/new')
  const f = byTestId(form.text, 'recipe-form')[0]
  assert.match(attr(f.tag, 'method') ?? '', /^post$/i)
  assert.equal(attr(f.tag, 'action'), '/recipes')
  const r = await c.post('/recipes', recipe)
  assert.equal(r.status, 303)
  const at = path(r.location)
  assert.match(at, /^\/recipes\/\d+$/)
  const page = await c.get(at)
  assert.deepEqual(texts(page.text, 'recipe-title'), ['Flatbread'])
  assert.deepEqual(texts(page.text, 'ingredient'), ['flour', 'water', 'salt'])
  assert.deepEqual(texts(page.text, 'step'), ['Mix.', 'Knead.', 'Cook in a hot pan.'])
  assert.deepEqual(texts(page.text, 'tag-link'), ['bread', 'quick'])
  assert.ok(texts((await c.get('/recipes?tag=bread')).text, 'recipe-link').includes('Flatbread'))
  assert.match((await c.get('/tags')).text, /bread/)
})

test('a form with errors is a 422 that keeps what was typed and names each problem', async () => {
  const c = new Client()
  await c.signIn()
  const count = async () => byTestId((await c.get('/recipes')).text, 'recipe-item').length
  const before = await count()
  const cases = [
    [{ ...recipe, title: '   ' }, ['title']],
    [{ ...recipe, title: 'x'.repeat(101) }, ['title']],
    [{ ...recipe, ingredients: '\n \n' }, ['ingredients']],
    [{ ...recipe, steps: '' }, ['steps']],
    [{ ...recipe, tags: 'ok, not ok!' }, ['tags']],
    [{ title: '', ingredients: '', steps: '', tags: '' }, ['title', 'ingredients', 'steps']],
  ]
  for (const [form, fields] of cases) {
    const r = await c.post('/recipes', form)
    assert.equal(r.status, 422, JSON.stringify(form))
    assert.deepEqual(byTestId(r.text, 'error').map(e => attr(e.tag, 'data-field')).sort(), [...fields].sort(), JSON.stringify(form))
    assert.equal(field(r.text, 'steps')?.trim(), form.steps.trim())
  }
  assert.equal(await count(), before, 'nothing was saved')
})

test('a title of exactly 100 characters is fine', async () => {
  const c = new Client()
  await c.signIn()
  assert.equal((await c.post('/recipes', { ...recipe, title: 'y'.repeat(100) })).status, 303)
})

test('what a user types is shown as text, never as markup', async () => {
  const c = new Client()
  await c.signIn()
  const r = await c.post('/recipes', { ...recipe, title: '<script>alert(1)</script>', ingredients: '<img src=x onerror=alert(1)>' })
  const page = await c.get(path(r.location))
  assert.doesNotMatch(page.text, /<script>alert\(1\)<\/script>/)
  assert.doesNotMatch(page.text, /<img src=x onerror/)
  assert.deepEqual(texts(page.text, 'recipe-title'), ['<script>alert(1)</script>'])
})

test('editing shows the recipe as it is, and saves changes', async () => {
  const c = new Client()
  await c.signIn()
  const form = await c.get('/recipes/3/edit')
  assert.equal(form.status, 200)
  assert.equal(field(form.text, 'title'), 'Pancakes')
  assert.equal(field(form.text, 'ingredients')?.trim().split('\n').map(s => s.trim()).join('|'), 'flour|milk|eggs|butter')
  assert.equal(attr(byTestId(form.text, 'recipe-form')[0].tag, 'action'), '/recipes/3')
  const r = await c.post('/recipes/3', { title: 'Crêpes', ingredients: 'flour\nmilk\neggs', steps: 'Whisk.\nFry thin.', tags: 'breakfast, french' })
  assert.equal(r.status, 303)
  assert.equal(path(r.location), '/recipes/3')
  const page = await c.get('/recipes/3')
  assert.deepEqual(texts(page.text, 'recipe-title'), ['Crêpes'])
  assert.deepEqual(texts(page.text, 'tag-link'), ['breakfast', 'french'])
  const bad = await c.post('/recipes/3', { title: '', ingredients: 'x', steps: 'y', tags: '' })
  assert.equal(bad.status, 422)
  assert.deepEqual(texts((await c.get('/recipes/3')).text, 'recipe-title'), ['Crêpes'], 'a bad edit changes nothing')
})

test('editing or deleting an unknown recipe is a 404', async () => {
  const c = new Client()
  await c.signIn()
  assert.equal((await c.get('/recipes/999/edit')).status, 404)
  assert.equal((await c.post('/recipes/999', recipe)).status, 404)
  assert.equal((await c.post('/recipes/999/delete', {})).status, 404)
})

test('deleting removes the recipe everywhere', async () => {
  const c = new Client()
  await c.signIn()
  const page = await c.get('/recipes/5')
  const del = byTestId(page.text, 'delete-form')[0]
  assert.match(attr(del.tag, 'method') ?? '', /^post$/i)
  assert.equal(attr(del.tag, 'action'), '/recipes/5/delete')
  const r = await c.post('/recipes/5/delete', {})
  assert.equal(r.status, 303)
  assert.equal(path(r.location), '/recipes')
  assert.equal((await c.get('/recipes/5')).status, 404)
  assert.ok(!texts((await c.get('/recipes')).text, 'recipe-link').includes('Guacamole'))
  assert.doesNotMatch((await c.get('/tags')).text, /snack/)
})
