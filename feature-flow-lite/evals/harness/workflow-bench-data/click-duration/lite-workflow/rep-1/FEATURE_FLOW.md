# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, `src/click/`).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), or `.venv/bin/pytest tests/test_types`
- Run it: `.venv/bin/python -c 'import click; ...'`, or write a small command in a scratch file
  and drive it with `click.testing.CliRunner().invoke(cmd, [...])` or `.venv/bin/python scratch.py --help`

## Conventions

- Every user-visible change: a bullet in `CHANGES.md` under the top `## Version X.Y.Z` /
  `Unreleased` heading, using MyST roles ({class}`X`, {meth}`X.y`, {pr}`N`/{issue}`N` when known).
- New parameter type: class in `src/click/types.py` (with an `XInfoDict` TypedDict when
  `to_info_dict` adds keys, `__repr__`, and a `.. versionadded::` in the docstring); exported in
  `src/click/__init__.py` as `from .types import X as X`; documented in `docs/api.md`
  (`.. autoclass::` in the Types section) and `docs/parameter-types.md` (Built-in Types
  Listing, plus a section with a `click:example` when it has options); tests in
  `tests/test_types/test_<Class>.py`, an entry in `tests/test_info_dict.py`, and a typing
  check under `tests/typing/`.
- Range-like types: help shows the range via `Option.get_help_extra` in `src/click/core.py`
  (currently only for `_NumberRangeBase`); errors read `{value} is not in the range {range}.`
- New stdlib imports at click import time must be in `ALLOWED_IMPORTS` in `tests/test_imports.py`.
- A parameter type whose Python value has its own syntax (e.g. `timedelta`) must make `--help`'s
  `default:` show the value in that syntax; `Option.get_help_extra` otherwise uses `str(default)`.

## Standing criteria

- The existing test suite still passes, and every Full check above passes.
- A new public feature follows the Conventions above.
- Invalid user input raises `click.BadParameter` (usage error, exit code 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Docs sentences and examples match what the code actually does (run the example).
- Drive the change through a real command with `CliRunner`, including `--help`, an env var
  value and a prompt, not only by calling `convert()` directly.
- New parameter type with a non-string default (trigger: `convert` branches on `isinstance(value, str)`):
  run `--help` with `show_default=True` and a typed default, and a command with a plain `int`/`float`
  Python default; the default must print in the type's input syntax and be converted or rejected deliberately.
