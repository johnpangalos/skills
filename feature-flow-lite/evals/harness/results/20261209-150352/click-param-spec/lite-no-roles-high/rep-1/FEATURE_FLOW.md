# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), pytest tests, Sphinx/MyST docs.

## Checks

- Full:
  - `.venv/bin/pytest` (pytest config turns every warning into an error)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (the `typing` tox env runs it)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `CliRunner().invoke(cli, [...])` in a scratch script.

## Conventions

- Any user-visible change: bullet under the topmost `Unreleased` version in `CHANGES.md`, using `{class}`/`{meth}` roles and `{pr}`/`{issue}` refs.
- New public method or attribute: docstring with `.. versionadded::`; a changed one gets `.. versionchanged::`. `docs/api.md` autodocs `Parameter` with `:members:`.
- Deprecation: `DeprecationWarning` saying "deprecated and will be removed in Click 9.0" and what to use instead; entry under "Deprecations" in `docs/upgrade-guides.md`; test in `tests/test_deprecations.py`.
- `warnings` and `keyword` are imported locally in `core.py`: `tests/test_imports.py` holds Click's import footprint to an allow-list.
- Tests: `tests/test_options.py`, `tests/test_arguments.py`, `tests/test_deprecations.py`; through `CliRunner` where there's a command line.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Click's own code never triggers its own `DeprecationWarning` (pytest runs with `-W error`).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling does that the new code should and doesn't is a finding.
- Every warning's `stacklevel` points at the user's line, not at Click or the stdlib (`abc.py` for class-definition warnings, since `Parameter` uses `ABCMeta`, and a user base class's own `__init_subclass__` hook that chains to `super()`).
