# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python (>=3.10) command line toolkit, typed, src layout.

## Checks

- Full:
  - `.venv/bin/pytest` (pyproject sets `filterwarnings = error`, so any stray warning fails)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's tox `typing` env)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `CliRunner().invoke(cli, [...])`

## Conventions

- New public API or deprecation: `src/click/core.py` (docstring with `.. versionadded::` /
  `.. deprecated::` for the unreleased version), `CHANGES.md` bullet under the topmost
  "Unreleased" version, `docs/upgrade-guides.md` under "Deprecations" (or "Changes" for
  behavior changes), and the topic page in `docs/`.
- Tests: option behavior in `tests/test_options.py`, argument behavior in
  `tests/test_arguments.py`, deprecations in `tests/test_deprecations.py`; plain pytest
  functions, `pytest.mark.parametrize` with `pytest.param(..., id=...)`.
- Deprecation warnings: `DeprecationWarning`, message names what replaces it and that it goes
  in Click 9.0; `import warnings` locally (`tests/test_imports.py` holds an import allow-list);
  `stacklevel=_outside_click_stacklevel()` so the warning points at the user's line.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.
- Importing click emits no warning and imports nothing outside `tests/test_imports.py`'s list.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs, changelog);
  anything the sibling does that the new code should and doesn't is a finding.
- Every user-visible message the change touches is checked through `CliRunner` output, not
  only through the method that builds it.
- A deprecation warning points at the user's line (`filename`/`lineno` of the warning), not at
  Click's or the stdlib's. A warning raised while a class is defined is also checked with a
  custom metaclass `__new__` and a base `__init_subclass__` in between.
