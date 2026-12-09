# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI toolkit (`src/click`, Python >= 3.10).

## Checks

- Full:
  - `.venv/bin/pytest` (pytest runs with `filterwarnings = error`: any stray warning fails)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, over `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env; type completeness must stay 100%)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a scratch script.

## Conventions

- Deprecation: warn `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()`, import
  `warnings` locally (`tests/test_imports.py` pins the import footprint); tests in
  `tests/test_deprecations.py`; entry in `docs/upgrade-guides.md` under Deprecations with the
  migration; `CHANGES.md` entry.
- New public API on a parameter: `.. versionadded::`/`.. versionchanged::` in the docstring,
  tests in `tests/test_options.py` / `tests/test_arguments.py`, user docs in
  `docs/parameters.md` (API reference is autodoc in `docs/api.md`).
- `CHANGES.md`: entries go under the top unreleased version (feature/deprecation work in the
  minor release, not the bugfix one); reference `{pr}`/`{issue}` when known.

## Standing criteria

- The existing test suite still passes, with no new warnings (`filterwarnings = error`).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives,
  docs, changelog); anything the sibling parameter class does that the new code should and
  doesn't is a finding.
- Behavior shared by `Option` and `Argument` is checked on both, plus a user subclass of each.
- User-visible messages are checked through `CliRunner` output, not only by calling methods.
- A `DeprecationWarning` points at the user's line: tests assert `record[0].filename == __file__`
  (a warning from `__init_subclass__` passes through `ABCMeta.__new__`).
- Docs and docstrings claim only what the code does: an override hook says which messages it
  changes and which it doesn't.
