# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), pytest tests, Sphinx/MyST docs.

## Checks

- Full (from `tests.yaml` / tox, using the repo virtualenv):
  - `.venv/bin/pytest` (pytest config turns every warning into an error)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a scratch script.

## Conventions

- Public API addition or change: `src/click/*.py` with a `.. versionadded::` / `.. versionchanged::`
  note in the docstring; entry under the top (unreleased) version in `CHANGES.md` using
  `{class}`/`{meth}` roles and `{pr}`/`{issue}`.
- Deprecation: `DeprecationWarning` with `stacklevel` pointing at user code, entry in
  `CHANGES.md`, bullet under "Deprecations" in `docs/upgrade-guides.md`, tests in
  `tests/test_deprecations.py`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`, docs in
  `docs/parameters.md` (or the options/arguments pages).
- `warnings` and `keyword` are imported locally: `tests/test_imports.py` restricts Click's
  import footprint.
- `Parameter` uses `ABCMeta`, so a warning raised from `__init_subclass__` needs `stacklevel=3`
  to point at the user's class statement (`ABCMeta.__new__` is a Python frame).

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, changelog,
  upgrade guide); anything the sibling does that the new code should and doesn't is a finding.
- Click's own code never triggers a deprecation it introduces (pytest's `error` filter catches
  it only on paths the tests exercise; grep for the old name).
