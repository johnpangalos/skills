# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Python CLI framework (`src/click`), pytest suite, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env; docs build needs the `docs` group, not in `.venv`)
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a scratch script

## Conventions

- Any user-visible change: entry under the topmost `Unreleased` version in `CHANGES.md`, using
  `{class}`/`{meth}` roles and `{pr}`/`{issue}` refs.
- Deprecation: `DeprecationWarning` naming the replacement, an entry under "Deprecations" in
  `docs/upgrade-guides.md`, a `.. versionchanged::`/`.. deprecated::` note in the docstring,
  tests in `tests/test_deprecations.py` (or the module's own test file).
- New public method/attribute: docstring with `.. versionadded::` for the unreleased version.
- Option behavior: tests in `tests/test_options.py`; argument behavior: `tests/test_arguments.py`.
- `warnings` and `keyword` are imported locally inside functions: `tests/test_imports.py`
  limits Click's import footprint.
- pytest runs with `filterwarnings = error`: any new warning Click emits breaks tests that
  trigger it unless they expect it.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings, versionadded, changelog,
  upgrade guide).
- Anything the sibling (the nearest existing method/attribute) does that the new code should and
  doesn't is a finding.
- Warnings point at the user's line (`stacklevel` / `_outside_click_stacklevel()`), not Click's.
