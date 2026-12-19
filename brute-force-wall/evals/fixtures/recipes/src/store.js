// Recipes in memory, copied from the seed on every start.
import * as seed from './seed.js'

let recipes = structuredClone(seed.recipes)
let nextId = Math.max(...recipes.map(r => r.id)) + 1

export function search({ q = '', tag = '' } = {}) {
  const needle = q.trim().toLowerCase()
  return recipes
    .filter(r => !needle || r.title.toLowerCase().includes(needle) || r.ingredients.some(i => i.toLowerCase().includes(needle)))
    .filter(r => !tag || r.tags.includes(tag))
    .sort((a, b) => a.title.localeCompare(b.title))
}

export const get = id => recipes.find(r => r.id === id)

export function create(fields) {
  const r = { id: nextId++, ...fields }
  recipes.push(r)
  return r
}

export function update(id, fields) {
  const r = get(id)
  if (r) Object.assign(r, fields)
  return r
}

export function remove(id) {
  const before = recipes.length
  recipes = recipes.filter(r => r.id !== id)
  return recipes.length < before
}

// Every tag with how many recipes have it, by name.
export function tags() {
  const counts = new Map()
  for (const r of recipes) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name))
}

export const user = (username, password) => seed.users.find(u => u.username === username && u.password === password)
