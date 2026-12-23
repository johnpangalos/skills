# Feature Flow: Datasette

## Kind

Existing codebase: Python ASGI web application (own router and `datasette/utils/asgi.py`
responses), CLI, plugin system. See `AGENTS.md` for the JavaScript and old-SQLite rules.

## Checks

- Full:
  - `.venv/bin/pytest -n auto` (CI splits it: `-n auto -m "not serial"`, then `-m serial`)
  - `.venv/bin/black --check .`
  - `.venv/bin/ruff check datasette tests`
  - `.venv/bin/cog --check README.md docs/*.rst`
  - `.venv/bin/blacken-docs -l 60 docs/*.rst`
  - `just codespell` (its commands are in the Justfile)
  - JavaScript changes: `npm run prettier -- --check`
  - SQL or schema changes: `scripts/test-old-sqlite.sh`
- Targeted: `.venv/bin/pytest tests/test_x.py -k name`
- Run it: `.venv/bin/datasette -i data.db --static assets:dir/ -p 8001`

## Conventions

- Every user-visible change: a bullet under Unreleased in `docs/changelog.rst`, grouped under
  a `~~~` heading, linking to docs with `:ref:`.
- HTTP behavior: code in `datasette/utils/asgi.py`, tests through `ds.client` in `tests/`,
  a sentence in the docs page for the feature.
- Settings, CLI options and plugin hooks: their docs page as well; tests check they are listed.

## Standing criteria

- The existing test suite still passes.
- Helpers in `datasette/utils/asgi.py` are imported by plugins: new arguments are optional and
  leave existing calls unchanged.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog).
- `route_path()` in `datasette/app.py` rewrites `Cache-Control` and `Vary` depending on status
  and route: a new status or static-like route needs checking with a cookie.
- Responses have the right CORS headers with `--cors`.
