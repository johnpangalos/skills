# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), pytest tests, MyST docs.

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`, `.venv/bin/mypy`
  (CI also runs `pyright --verifytypes click` via `tox -e typing` and pre-commit via `tox -e style`)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a scratch script

## Conventions

- Any user-visible change: entry under the topmost `Unreleased` version in `CHANGES.md`, with `{pr}`/`{issue}` refs where known.
- Deprecation: entry in `docs/upgrade-guides.md` under "Deprecations" with how to migrate; tests in `tests/test_deprecations.py`; warnings use `DeprecationWarning` and `stacklevel=_outside_click_stacklevel()`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py` / `tests/test_basic.py`; docs in `docs/parameters.md`, `docs/options.md`, `docs/arguments.md`.
- New public method/attribute: docstring with `.. versionadded::`/`.. versionchanged::` for the unreleased version.
- `import warnings` / `import keyword` stay local inside functions (`tests/test_imports.py` holds the import footprint).

## Standing criteria

- The existing test suite still passes (pytest runs with `filterwarnings = error`, so any new warning Click emits internally fails tests).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives, docs, changelog, upgrade guide).
- Anything the sibling (`Option` vs `Argument`, or the existing method being replaced) does that the new code should and doesn't is a finding.
- Click's own code paths never trigger its own deprecation warnings (grep `src/` for the deprecated name).
