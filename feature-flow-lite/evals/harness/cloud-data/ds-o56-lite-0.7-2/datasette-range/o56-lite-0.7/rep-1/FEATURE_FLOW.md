# Feature Flow: Datasette

## Kind

Existing codebase: Python ASGI web application and CLI, with a plugin system and plain JavaScript in `datasette/static/`.

## Checks

- Full: `.venv/bin/pytest -n auto`
- Full: `.venv/bin/black --check .`
- Full: `.venv/bin/ruff check datasette tests`
- Full: `.venv/bin/cog --check docs/*.rst`
- Full: `.venv/bin/blacken-docs -l 60 docs/*.rst` (rewrites files; must leave no diff)
- Full, if JavaScript or CSS changed: `npm run prettier -- --check`
- Full, if SQL, pragmas or schema introspection changed: `scripts/test-old-sqlite.sh` (needs Docker)
- Targeted: `.venv/bin/pytest tests/test_x.py -k name`
- Run it: `.venv/bin/datasette data.db -p 8001`, or `await Datasette().client.get(path)` in a script

## Conventions

- Every change: an entry in the "Unreleased" section of `docs/changelog.rst`, under a `~~~` subheading ("Other changes" for small ones), linking to the docs with `:ref:`.
- Behavior users see: the matching page in `docs/`.
- Tests: `tests/test_<area>.py`, async functions using `datasette.client`, parametrized for variants.

## Standing criteria

- The existing test suite still passes.
- Functions plugins may import keep working when called as before.
- `AGENTS.md` is followed.

## Reviewer checklist

- The change follows the patterns around it: naming, registration, docs, changelog.
- A new response status or header still gets the right `Cache-Control`, `Vary` and CORS headers: `DatasetteRouter.route_path()` in `datasette/app.py` rewrites them depending on the status and on who is signed in.
