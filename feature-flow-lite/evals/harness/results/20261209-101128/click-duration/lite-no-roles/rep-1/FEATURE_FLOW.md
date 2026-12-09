# Feature Flow: Click

## Kind

Library (existing codebase): Python CLI framework, `src/click`, docs in Sphinx/MyST under `docs/`.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`; `.venv/bin/mypy`; `.venv/bin/pyright` (CI's typing env runs mypy and pyright on `src` and `tests/typing`; it also runs `pyright --ignoreexternal --verifytypes click`). Pyright reports 5 errors on the base tree, so compare its count against the base rather than expecting zero. Sphinx isn't in `.venv`, so run a docs example by hand through `CliRunner`.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a scratch script with `@click.command()` invoked through `click.testing.CliRunner`, or `.venv/bin/python script.py --help`

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py` (`from .types import X as X`), tests in `tests/test_types/test_<Name>.py`, an `info_dict` case in `tests/test_info_dict.py`, `autoclass` in `docs/api.md` (Types section) and in the "Built-in Types Listing" of `docs/parameter-types.md`, plus a prose section there if it has options.
- Changelog: a bullet in `CHANGES.md` under the top `Unreleased` version, referencing classes as {class}`Name`.
- New stdlib imports at click import time must be in `ALLOWED_IMPORTS` in `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above, with `versionadded` in its docstring.
- Bad user input raises `BadParameter` (usage error, exit code 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling (e.g. `IntRange` for a ranged type) does that the new code should and doesn't is a finding, including help-text range display in `Option.get_help_extra` and `to_info_dict`.
- Type errors from mypy strict and pyright basic on `src`.
- A parameter type's own error message must not raise: `repr()`/`str()` of an int over 4300 digits raises `ValueError`, so probe huge Python defaults as well as huge strings.
