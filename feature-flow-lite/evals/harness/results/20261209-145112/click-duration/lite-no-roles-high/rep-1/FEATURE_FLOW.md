# Feature Flow: Click

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, `src/click`).

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict; checks `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's `tox -e typing`), when installed
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: write a small `@click.command()` script and call it with `.venv/bin/python script.py ARGS`,
  or use `click.testing.CliRunner` in a probe.

## Conventions

- New parameter type: class in `src/click/types.py` (with a `versionadded` in its docstring),
  re-exported in `src/click/__init__.py` (`from .types import X as X`), `autoclass` in
  `docs/api.md` and in the "Built-in Types Listing" of `docs/parameter-types.md`, tests in
  `tests/test_types/test_<Name>.py`, an entry in `tests/test_info_dict.py`, and a typing check
  in `tests/typing/`.
- Modules import gettext as `_`: never use `_` as a throwaway loop variable (ruff F402).
- Changelog: a bullet in `CHANGES.md` under the top "Unreleased" version, using MyST roles
  (`{class}`, `{pr}`, `{issue}`).

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Bad user input raises `click.BadParameter` (usage error, exit code 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type does that the new code should and doesn't is a finding.
- Help output (`--help` range/default/metavar) and `to_info_dict` for any new parameter type.
- `show_default` text for a Python-object default (`str(value)`) is something the type
  accepts back on the command line.
- Values that arrive already converted (Python defaults, prompts with `param=None, ctx=None`).
