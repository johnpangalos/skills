# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI toolkit (`src/click`), Python >= 3.10.

## Checks

- Full:
  - `.venv/bin/pytest` (pyproject sets `filterwarnings = error`, so any stray warning fails)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env; may need network)
  - CI also runs `pre-commit run --all-files` (codespell) and `sphinx-build -W` on `docs/`;
    neither tool is in `.venv`.
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner().invoke(cmd, args)`

## Conventions

- Any user-visible change: a bullet in `CHANGES.md` under the newest "Unreleased" version.
  Features and deprecations go in the minor release (`8.6.0`), fixes in the patch one
  (`8.5.1`). Bullets use MyST roles: {class}`Option`, {meth}`Option.get_help_spec`, {pr}`N`.
- Deprecation: also a bullet under "Deprecations" in `docs/upgrade-guides.md` saying what to
  use instead; tests in `tests/test_deprecations.py`; message says "is deprecated and will be
  removed in Click 9.0"; `import warnings` locally inside the function (`tests/test_imports.py`
  holds the import footprint); stacklevel from `_outside_click_stacklevel()` or `2`.
- Public API: docstring with `.. versionadded::` / `.. versionchanged::` / `.. deprecated::`
  for the new version. `docs/api.md` documents `Parameter` with `:members:` only.
- Option behavior tests in `tests/test_options.py`, argument tests in `tests/test_arguments.py`.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs,
  changelog); anything the sibling does that the new code should and doesn't is a finding.
- A warning's reported filename and line are the user's, not Click's or `abc.py`'s. A
  class-definition warning (`__init_subclass__`) must also get past a custom metaclass's
  `__new__`: test it with an `ABCMeta` subclass and check `lineno`.
- Click's own code does not call anything it deprecates (the suite runs with warnings as
  errors, but import-time warnings escape it: check `python -W error -c 'import click'`).
