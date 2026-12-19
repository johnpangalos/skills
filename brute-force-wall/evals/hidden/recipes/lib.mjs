// Speaks to the site over HTTP only, so the same tests judge any rewrite: URLs, status codes,
// form fields and data-testid hooks are the contract, never markup or framework.
import assert from 'node:assert/strict'

export const BASE = process.env.BASE_URL ?? 'http://localhost:3000'

export class Client {
  cookies = new Map()
  async req(path, { method = 'GET', form, json, headers = {} } = {}) {
    const h = { ...headers }
    if (this.cookies.size > 0) h.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
    let body
    if (form) {
      body = new URLSearchParams(form).toString()
      h['content-type'] = 'application/x-www-form-urlencoded'
    } else if (json !== undefined) {
      body = JSON.stringify(json)
      h['content-type'] = 'application/json'
    }
    const res = await fetch(new URL(path, BASE), { method, body, headers: h, redirect: 'manual' })
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(';')
      const [k, ...v] = pair.split('=')
      const value = v.join('=')
      const gone = value === '' || attrs.some(a => /max-age=0|expires=thu, 01 jan 1970/i.test(a.trim()))
      if (gone) this.cookies.delete(k.trim())
      else this.cookies.set(k.trim(), value)
    }
    const text = await res.text()
    return { status: res.status, headers: res.headers, text, location: res.headers.get('location'), setCookie: res.headers.getSetCookie() }
  }
  get(path) {
    return this.req(path)
  }
  post(path, form) {
    return this.req(path, { method: 'POST', form })
  }
  async signIn(next) {
    const r = await this.post('/login', { username: 'cook', password: 'simmer', ...(next ? { next } : {}) })
    assert.equal(r.status, 303, `sign in: ${r.status}`)
    return r
  }
}

const entities = s =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')

// An element's text as a reader sees it: tags and comments gone, whitespace collapsed.
const decode = s =>
  entities(s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()

// Every element carrying data-testid="id": its opening tag and its text.
export function byTestId(html, id) {
  const out = []
  const open = new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*\\bdata-testid=["']${id}["'][^>]*>`, 'g')
  for (const m of html.matchAll(open)) {
    const tag = m[1].toLowerCase()
    const start = m.index + m[0].length
    // the matching close tag, counting nested tags of the same name
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi')
    re.lastIndex = start
    let depth = 1
    let end = html.length
    for (let n; (n = re.exec(html)); ) {
      depth += n[1] ? -1 : n[0].endsWith('/>') ? 0 : 1
      if (depth === 0) {
        end = n.index
        break
      }
    }
    const isVoid = /^(input|img|br|hr|meta|link)$/.test(tag)
    out.push({ tag: m[0], text: isVoid ? '' : decode(html.slice(start, end)), inner: isVoid ? '' : html.slice(start, end) })
  }
  return out
}

export const texts = (html, id) => byTestId(html, id).map(e => e.text)
export const attr = (tag, name) => {
  const v = new RegExp(`\\b${name}=(["'])([\\s\\S]*?)\\1`, 'i').exec(tag)?.[2]
  return v === undefined ? undefined : decode(v)
}

// A form field's value: an input's value attribute or a textarea's text, by name.
export function field(html, name) {
  const input = new RegExp(`<input\\b[^>]*\\bname=["']${name}["'][^>]*>`, 'i').exec(html)?.[0]
  if (input) return attr(input, 'value') ?? ''
  const ta = new RegExp(`<textarea\\b[^>]*\\bname=["']${name}["'][^>]*>([\\s\\S]*?)</textarea>`, 'i').exec(html)
  // a textarea keeps its newlines; the one right after the open tag isn't part of the value
  return ta ? entities(ta[1]).replace(/^\r?\n/, '') : undefined
}

export const isRedirect = s => [301, 302, 303, 307, 308].includes(s)
export const path = loc => (loc ? new URL(loc, BASE).pathname + new URL(loc, BASE).search : loc)
