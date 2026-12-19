// The recipes site: server-rendered pages and a small JSON API.
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import express from 'express'

import * as store from './store.js'
import * as validate from './validate.js'

const app = express()
app.set('view engine', 'ejs')
app.set('views', fileURLToPath(new URL('../views', import.meta.url)))
app.use(express.urlencoded({ extended: false }))
app.use(express.json())
app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))))

// Sessions: a random id in an HttpOnly cookie, mapped to a username here.
const sessions = new Map()
app.use((req, res, next) => {
  const sid = /(?:^|;\s*)sid=([a-f0-9]{32})/.exec(req.headers.cookie ?? '')?.[1]
  req.user = sid ? sessions.get(sid) : undefined
  res.locals.user = req.user
  next()
})

const signedIn = (req, res, next) => (req.user ? next() : res.redirect(302, `/login?next=${encodeURIComponent(req.originalUrl)}`))
// Only a path on this site: never another host, so a link can't send a signed-in user away.
const local = next => (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/recipes')
const idOf = req => (/^\d+$/.test(req.params.id) ? Number(req.params.id) : -1)
const notFound = res => res.status(404).render('not-found')
const formOf = r => ({ title: r.title, ingredients: r.ingredients.join('\n'), steps: r.steps.join('\n'), tags: r.tags.join(', ') })

app.get('/', (req, res) => res.redirect(302, '/recipes'))

app.get('/recipes', (req, res) => {
  const q = String(req.query.q ?? '')
  const tag = String(req.query.tag ?? '')
  res.render('list', { recipes: store.search({ q, tag }), q, tag })
})

app.get('/recipes/new', signedIn, (req, res) => res.render('form', { action: '/recipes', heading: 'New recipe', values: {}, errors: {} }))

app.post('/recipes', signedIn, (req, res) => {
  const v = validate.recipe(req.body)
  if (v.errors) return res.status(422).render('form', { action: '/recipes', heading: 'New recipe', values: req.body, errors: v.errors })
  res.redirect(303, `/recipes/${store.create(v.fields).id}`)
})

app.get('/recipes/:id', (req, res) => {
  const r = store.get(idOf(req))
  return r ? res.render('detail', { r }) : notFound(res)
})

app.get('/recipes/:id/edit', signedIn, (req, res) => {
  const r = store.get(idOf(req))
  return r ? res.render('form', { action: `/recipes/${r.id}`, heading: `Edit ${r.title}`, values: formOf(r), errors: {} }) : notFound(res)
})

app.post('/recipes/:id', signedIn, (req, res) => {
  const r = store.get(idOf(req))
  if (!r) return notFound(res)
  const v = validate.recipe(req.body)
  if (v.errors) return res.status(422).render('form', { action: `/recipes/${r.id}`, heading: `Edit ${r.title}`, values: req.body, errors: v.errors })
  store.update(r.id, v.fields)
  res.redirect(303, `/recipes/${r.id}`)
})

app.post('/recipes/:id/delete', signedIn, (req, res) => (store.remove(idOf(req)) ? res.redirect(303, '/recipes') : notFound(res)))

app.get('/tags', (req, res) => res.render('tags', { tags: store.tags() }))

app.get('/login', (req, res) => res.render('login', { next: local(req.query.next), error: undefined, username: '' }))

app.post('/login', (req, res) => {
  const u = store.user(String(req.body.username ?? ''), String(req.body.password ?? ''))
  if (!u) return res.status(401).render('login', { next: local(req.body.next), error: 'Wrong username or password', username: String(req.body.username ?? '') })
  const sid = randomBytes(16).toString('hex')
  sessions.set(sid, u.username)
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax', path: '/' })
  res.redirect(303, local(req.body.next))
})

app.post('/logout', (req, res) => {
  const sid = /(?:^|;\s*)sid=([a-f0-9]{32})/.exec(req.headers.cookie ?? '')?.[1]
  if (sid) sessions.delete(sid)
  res.clearCookie('sid', { path: '/' })
  res.redirect(303, '/recipes')
})

// ---------- JSON API ----------

const summary = r => ({ id: r.id, title: r.title, tags: r.tags })

app.get('/api/recipes', (req, res) => res.json(store.search({ q: String(req.query.q ?? ''), tag: String(req.query.tag ?? '') }).map(summary)))

app.get('/api/recipes/:id', (req, res) => {
  const r = store.get(idOf(req))
  return r ? res.json(r) : res.status(404).json({ error: 'not found' })
})

app.post('/api/recipes', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'sign in first' })
  const v = validate.recipe(req.body ?? {})
  if (v.errors) return res.status(422).json({ errors: v.errors })
  res.status(201).json(store.create(v.fields))
})

app.use((req, res) => notFound(res))

const port = Number(process.env.PORT ?? 3000)
app.listen(port, () => console.log(`recipes on http://localhost:${port}`))
