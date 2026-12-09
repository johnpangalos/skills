# Feature Flow: Click

## Kind

Existing codebase of a Python library (Click, the CLI toolkit); src layout, pytest, flit.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's `tox -e typing`)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."`, or `click.testing.CliRunner` in a scratch script.

## Conventions

- Any user-visible change: entry under the topmost `Unreleased` version in `CHANGES.md`, with
  `{pr}`/`{issue}` refs and `{meth}`/`{class}` roles for API names.
- Deprecation: also a bullet under "Deprecations" in `docs/upgrade-guides.md`, a test in
  `tests/test_deprecations.py`, and a `.. deprecated::` / `.. versionadded::` note in the
  docstring. Warn with `DeprecationWarning`; import `warnings` locally (`tests/test_imports.py`
  limits Click's import footprint).
- New parameter API: `src/click/core.py`, tests in `tests/test_options.py` /
  `tests/test_arguments.py`, docs in `docs/parameters.md` (or `docs/options.md`,
  `docs/arguments.md`).
- pytest runs with `filterwarnings = error`: any test that triggers a warning must expect it.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs,
  changelog); anything the sibling does that the new code should and doesn't is a finding.
- No new module-level imports in `click` (see `tests/test_imports.py`).
- A warning raised at class definition (`__init_subclass__`) on a `Parameter` subclass must skip
  the `ABCMeta.__new__` frame too, or it points into `<frozen abc>`; test `record[0].filename`.
- Docs build (`sphinx-build -W`, CI's `tox -e docs`) is not installed in `.venv`; say so if skipped.
