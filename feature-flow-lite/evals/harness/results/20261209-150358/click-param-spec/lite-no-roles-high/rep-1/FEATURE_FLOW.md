# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, a CLI toolkit); src layout, pytest, flit.

## Checks

- Full:
  - `.venv/bin/pytest` (pytest config turns every warning into an error)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's `typing` tox env)
  - `.venv/bin/pre-commit run --all-files` when available offline (codespell, whitespace)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner().invoke(cmd, args)`

## Conventions

- Any user-visible change: a bullet under the topmost `## Version X.Y.Z` / `Unreleased` in
  `CHANGES.md`, MyST roles (`{class}`, `{meth}`, `{pr}`), wrapped near 80 columns.
- Deprecation: warn with `DeprecationWarning` and say "will be removed in Click 9.0", a bullet
  under `### Deprecations` in `docs/upgrade-guides.md` naming the replacement, and a test in
  `tests/test_deprecations.py` or next to the feature's tests.
- New public method or property: docstring with `.. versionadded::` /
  `.. versionchanged::`; parameter features documented in `docs/parameters.md`.
- Tests live in `tests/test_<area>.py` (`test_options.py`, `test_arguments.py`, ...) as plain
  functions using the `runner` fixture.
- Imports of `warnings` inside `click.core` are local (see `tests/test_imports.py`).

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings, changelog, upgrade guide).
- Anything the sibling (the closest existing parameter/option feature) does that the new code
  should and doesn't is a finding.
- A deprecation warning points at the user's line (`stacklevel`), not at Click's internals.
  `Parameter` is an `ABC`, so a warning raised from `__init_subclass__` has `ABCMeta.__new__`
  between it and the class statement; test the warning's `filename`.
- An unexposed parameter can have no declarations (`Option([], expose_value=False)`): code
  reading `opts`, `secondary_opts` or `name` must handle them empty.
