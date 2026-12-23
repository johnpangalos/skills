# Feature Flow: Datasette

## Kind

Existing codebase of an HTTP server and CLI; Python, ASGI, SQLite.

## Checks

- Full:
  - `.venv/bin/pytest -n auto` (CI runs `-m "not serial"` with `-n auto`, then `-m serial` alone)
  - `.venv/bin/black --check .`
  - `.venv/bin/ruff check datasette tests`
  - `.venv/bin/cog --check docs/*.rst`
  - `.venv/bin/blacken-docs -l 60 docs/*.rst`
  - `.venv/bin/codespell docs/*.rst --ignore-words docs/codespell-ignore-words.txt` (also `datasette -S datasette/static` and `tests`)
  - `npm run prettier -- --check` if JavaScript changed
  - `scripts/test-old-sqlite.sh` if SQL, pragmas or schema introspection changed (needs Docker)
- Targeted: `.venv/bin/pytest tests/test_x.py -k name`
- Run it: `.venv/bin/datasette data.db -p 8001`, or `await Datasette(...).client.get(path)` in-process

## Conventions

- Any user-visible change: a bullet in the Unreleased section of `docs/changelog.rst`, under a `~~~` heading for its area, and the docs page that covers the feature.
- New setting: `SETTINGS` in `datasette/app.py`, `docs/settings.rst`, `docs/cli-reference.rst` (cog).
- HTTP behavior: `datasette/utils/asgi.py`, tests in `tests/test_html.py` or their own `tests/test_*.py`, using `datasette.client`.
- JavaScript: see `AGENTS.md`; browser tests in `tests/browser/`.

## Standing criteria

- The existing test suite still passes.
- Helpers in `datasette/utils/asgi.py` keep working for plugins that call them with the old arguments.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog).
- A new response status or header also goes through `DatasetteRouter.route_path()` in `datasette/app.py`, which rewrites `Cache-Control` and `Vary` by status: check it with a cookie and an `Authorization` header.
- HEAD, 304 and error responses carry the headers their status calls for.
