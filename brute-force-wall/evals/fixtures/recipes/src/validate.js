// A recipe from form or JSON fields: { fields } when it is valid, { errors } by field when not.
const lines = v => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map(s => String(s).trim()).filter(Boolean)

export function recipe(input) {
  const title = String(input.title ?? '').trim()
  const ingredients = lines(input.ingredients)
  const steps = lines(input.steps)
  const tags = [...new Set((Array.isArray(input.tags) ? input.tags : String(input.tags ?? '').split(',')).map(t => String(t).trim().toLowerCase()).filter(Boolean))]
  const errors = {}
  if (!title) errors.title = 'Title is required'
  else if (title.length > 100) errors.title = 'Title must be at most 100 characters'
  if (ingredients.length === 0) errors.ingredients = 'Add at least one ingredient'
  if (steps.length === 0) errors.steps = 'Add at least one step'
  if (tags.some(t => !/^[a-z0-9-]{1,30}$/.test(t))) errors.tags = 'Tags are letters, digits and dashes, up to 30 each'
  return Object.keys(errors).length > 0 ? { errors } : { fields: { title, ingredients, steps, tags } }
}
