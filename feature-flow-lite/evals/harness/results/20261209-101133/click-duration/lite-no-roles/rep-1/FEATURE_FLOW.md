# Feature Flow: Click

## Kind

Existing codebase of a library: Python CLI toolkit (`src/click`), pytest, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy` (checks `src` and `tests/typing`)
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's `tox -e typing` runs it after mypy)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a scratch script

## Conventions

- Every change: `CHANGES.md` entry under the topmost "Unreleased" version, with `{pr}`/`{issue}` refs where known.
- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`), `autoclass` in `docs/api.md` (Types section) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, tests in `tests/test_types/test_<Name>.py`,
  an entry in `tests/test_info_dict.py`, typing checks in `tests/typing/typing_*.py`.
- Range-like types: shown in option help via `Option.get_help_extra` in `src/click/core.py`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- User input errors are `BadParameter`/`UsageError` (exit 2, message on stderr), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling (`IntRange`, `DateTime`) does that the new code should and doesn't is a finding.
- `tests/test_imports.py` allows only a fixed set of stdlib imports at `import click` time.
