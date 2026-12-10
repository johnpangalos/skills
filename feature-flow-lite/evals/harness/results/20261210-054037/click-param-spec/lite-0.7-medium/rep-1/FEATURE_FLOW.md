# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (`src/click`), pytest tests.

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`,
  `.venv/bin/mypy`, `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's tox
  `typing` env runs both type checkers)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a scratch script

## Conventions

- Any user-visible change: an entry under the top (unreleased) version in `CHANGES.md`, with
  `{class}`/`{meth}` roles and an `{issue}`/`{pr}` reference when one exists.
- New deprecation: a bullet under "Deprecations" in `docs/upgrade-guides.md` saying what to
  migrate to; tests in `tests/test_deprecations.py`; the warning is a `DeprecationWarning`
  with a stacklevel pointing at user code (`_outside_click_stacklevel()` or `2`).
- A warning raised at class definition (`__init_subclass__`) has to walk past
  `ABCMeta.__new__` and metaclass frames to point at the class statement; test its `lineno`.
- New public API on a class: a `.. versionadded::` / `.. versionchanged::` note in its
  docstring; tests in the matching `tests/test_<module>.py` (options in `test_options.py`,
  arguments in `test_arguments.py`).
- Imports of `warnings`/`keyword` inside `click.core` stay local: `tests/test_imports.py`
  holds Click's import footprint to an allow-list.

## Standing criteria

- The existing test suite still passes; pytest runs with `filterwarnings = error`, so Click
  must not trigger its own deprecation warnings.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs,
  changelog); anything the sibling does that the new code should and doesn't is a finding.
- A deprecated attribute is no longer read anywhere in `src/click` (grep for it).
