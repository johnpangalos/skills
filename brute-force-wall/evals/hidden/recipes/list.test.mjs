import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client, attr, byTestId, isRedirect, path, texts } from './lib.mjs'

const c = new Client()
const titles = async q => texts((await c.get(`/recipes${q}`)).text, 'recipe-link')

test('/ redirects to /recipes', async () => {
  const r = await c.get('/')
  assert.ok(isRedirect(r.status), String(r.status))
  assert.equal(path(r.location), '/recipes')
})

test('the list shows every recipe, sorted by title, each linking to its page', async () => {
  const r = await c.get('/recipes')
  assert.equal(r.status, 200)
  assert.deepEqual(texts(r.text, 'recipe-link'), ['Chicken noodle soup', 'Guacamole', 'Lentil curry', 'Pancakes', 'Shakshuka', 'Tomato soup'])
  assert.equal(byTestId(r.text, 'recipe-item').length, 6)
  const hrefs = byTestId(r.text, 'recipe-link').map(e => attr(e.tag, 'href'))
  assert.equal(hrefs[0], '/recipes/4')
  assert.equal(texts(r.text, 'empty').length, 0)
})

test('search matches titles and ingredients, ignoring case', async () => {
  assert.deepEqual(await titles('?q=soup'), ['Chicken noodle soup', 'Tomato soup'])
  assert.deepEqual(await titles('?q=COCONUT'), ['Lentil curry'])
  assert.deepEqual(await titles('?q=%20eggs%20'), ['Pancakes', 'Shakshuka'])
})

test('a tag filters, and combines with a search', async () => {
  assert.deepEqual(await titles('?tag=vegan'), ['Guacamole', 'Lentil curry'])
  assert.deepEqual(await titles('?q=soup&tag=vegetarian'), ['Tomato soup'])
  const r = await c.get('/recipes?tag=vegan')
  assert.match(texts(r.text, 'active-tag').join(' '), /vegan/)
})

test('no match says so', async () => {
  for (const q of ['?q=durian', '?tag=nope', '?q=soup&tag=vegan']) {
    const r = await c.get(`/recipes${q}`)
    assert.equal(r.status, 200)
    assert.equal(byTestId(r.text, 'recipe-item').length, 0, q)
    assert.equal(texts(r.text, 'empty').length, 1, q)
  }
})

test('the search form is a plain GET form to /recipes that keeps the query', async () => {
  const r = await c.get('/recipes?q=soup')
  const form = byTestId(r.text, 'search-form')[0]
  assert.ok(form, 'search-form')
  assert.match(attr(form.tag, 'method') ?? 'get', /^get$/i)
  assert.equal(attr(form.tag, 'action'), '/recipes')
  assert.equal(attr(byTestId(r.text, 'search-input')[0].tag, 'value'), 'soup')
})

test('a hostile query is shown as text', async () => {
  const r = await c.get(`/recipes?q=${encodeURIComponent('"><script>alert(1)</script>')}`)
  assert.equal(r.status, 200)
  assert.doesNotMatch(r.text, /<script>alert\(1\)<\/script>/)
})
