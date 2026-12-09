# Feature Flow: Click

## Kind

Library: Python command-line interface toolkit (`src/click`), Python 3.10+, tests with
pytest, docs with Sphinx + MyST.

## Checks

- Full (CI runs these through tox; locally use the project's `.venv`):
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check` (`pyproject.toml` sets `fix = true`, so this rewrites files; use
    `--no-fix` to only report)
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: build a `click.command()` in a script and call it with `CliRunner().invoke(cmd, args)`
  from `click.testing`, or run the script with `.venv/bin/python`.

## Conventions

- New parameter type: class in `src/click/types.py`; export in `src/click/__init__.py`
  (`from .types import X as X`); `autoclass` in `docs/api.md` (Types section) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, plus an example section there when it
  has options; `to_info_dict` case in `tests/test_info_dict.py`; tests in
  `tests/test_types/test_<Name>.py`; a `tests/typing/typing_*.py` `assert_type` check for the
  converted value's type.
- Changelog: a bullet under the topmost `Unreleased` version in `CHANGES.md`, using MyST roles
  (`{class}`, `{meth}`, `{pr}`, `{issue}`).
- Docstrings: reST, with `.. versionadded:: <unreleased version>`.
- New imports in `click` must be in `ALLOWED_IMPORTS` in `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Bad user input fails with a `BadParameter`/`UsageError` (exit code 2, message on stderr),
  never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling (another type, option, decorator) does that the new code should and
  doesn't is a finding: `to_info_dict`, `__repr__`, metavar, help-text extras, prompt use with
  `param=None, ctx=None`, already-converted values passed to `convert`.
- Overflow and huge inputs on anything parsed from the command line.
- Docs examples in `docs/` actually run (they are `click:example` / `click:run` blocks).
