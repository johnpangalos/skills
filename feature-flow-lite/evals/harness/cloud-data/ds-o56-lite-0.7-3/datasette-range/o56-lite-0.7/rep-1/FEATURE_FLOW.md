# Feature Flow: Datasette

## Kind

Existing codebase: Python ASGI web application, CLI and plugin host for SQLite databases

## Checks

- Full: `.venv/bin/pytest -n auto -m "not serial"`
- Full: `.venv/bin/pytest -m serial`
- Full: `.venv/bin/black --check .`
- Full: `.venv/bin/ruff check datasette tests`
- Full: `.venv/bin/cog --check README.md docs/*.rst`
- Full: `.venv/bin/blacken-docs -l 60 docs/*.rst` (rewrites files; must change nothing)
- Full: `.venv/bin/codespell docs/*.rst --ignore-words docs/codespell-ignore-words.txt` (also over `datasette -S datasette/static` and `tests`)
- JavaScript or CSS changes: `npm run prettier -- --check`
- SQL, pragma or schema changes: `scripts/test-old-sqlite.sh` (needs Docker)
- Targeted: `.venv/bin/pytest tests/test_html.py -k name`
- Run it: `.venv/bin/datasette data.db -p 8001`

## Conventions

- Every user-visible change: an entry in the "Unreleased" section of `docs/changelog.rst`, and the docs page that covers the feature.
- HTTP behavior: code in `datasette/utils/asgi.py` or `datasette/views/`, tests in `tests/` using `await ds.client.get(...)`.
- New setting or CLI option: `datasette/app.py` or `datasette/cli.py`, `docs/settings.rst`, and `docs/cli-reference.rst` regenerated with cog.
- JavaScript: no native `alert()`, `confirm()` or `prompt()`, see `AGENTS.md`.

## Standing criteria

- The existing test suite still passes.
- Static file responses stay publicly cacheable for signed-in users, and all other responses stay private: `DatasetteRouter.route_path()` in `datasette/app.py` decides by status code.

## Reviewer checklist

- The change follows the patterns around it: naming, registration, docs, changelog.
- Anything the closest sibling does that the new code should do and doesn't is a finding.
- HTTP changes work against a real `datasette` server, not only `ds.client`: uvicorn enforces `Content-Length`.
