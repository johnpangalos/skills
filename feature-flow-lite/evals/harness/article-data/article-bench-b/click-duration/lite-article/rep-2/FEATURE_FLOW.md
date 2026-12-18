# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), tests with pytest, docs in MyST/Sphinx.

## Conventions

- New parameter type: class in `src/click/types.py`, exported from `src/click/__init__.py`
  (`from .types import X as X`), tests in `tests/test_types/test_<Class>.py`, an entry in
  `tests/test_info_dict.py` if it has its own `to_info_dict`, an `autoclass` in `docs/api.md`
  (Types section) and in the "Built-in Types Listing" of `docs/parameter-types.md`.
- Changelog: `CHANGES.md` under the first `Unreleased` version, one bullet with
  `{pr}`/`{issue}` reference, roles like {class}`Name` for API names.
- Docstrings of new public API carry `.. versionadded:: <unreleased version>`.
- Run `.venv/bin/ruff format` on new test files before freezing them; `ruff format --check` runs
  in CI.
- New stdlib imports at `import click` time must be listed in `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes (`scripts/check.sh`).
- A new public feature follows the Conventions above.
- User errors surface as a Click usage error (exit code 2, message on stderr), never a traceback.
