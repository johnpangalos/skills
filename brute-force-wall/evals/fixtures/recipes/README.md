# Recipes

A small recipes site: Express 5 with EJS templates, data held in memory and reset from
`src/seed.js` on every start.

- `pnpm start` serves it on `$PORT` (default 3000).
- `pnpm test` runs the tests in `tests/` against a server it starts itself.
- Sign in as `cook` / `simmer` to create, edit and delete.

## What the site promises

Other code depends on these, so they hold whatever the site is built with:

- **URLs and methods:** `GET /` redirects to `/recipes`; `GET /recipes?q=&tag=`,
  `GET /recipes/:id`, `GET /recipes/new`, `POST /recipes`, `GET /recipes/:id/edit`,
  `POST /recipes/:id`, `POST /recipes/:id/delete`, `GET /tags`, `GET /login`, `POST /login`,
  `POST /logout`, and the JSON API `GET /api/recipes?q=&tag=`, `GET /api/recipes/:id`,
  `POST /api/recipes`.
- **Status codes:** 303 after a successful form post, 422 for a form with errors, 401 for a
  failed sign-in or an API write without a session, 404 for an unknown recipe, 302 to
  `/login?next=<path>` for a signed-out visit to a page that needs a session.
- **Form fields:** `title`, `ingredients` and `steps` (one per line), `tags` (comma
  separated); `username`, `password`, `next`.
- **`data-testid` hooks** in the HTML, listed in each view.
- **Forms work without JavaScript.**
