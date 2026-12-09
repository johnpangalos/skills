# Feature Flow: Click

## Kind

Existing codebase of a Python library (Click, CLI framework); Python 3.10+, pytest, mypy strict.

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`,
  `.venv/bin/mypy` (CI runs these through tox and pre-commit; mypy covers `src` and
  `tests/typing`)
- pyproject sets ruff `fix = true`, so `ruff check` rewrites files; use `ruff check --no-fix`
  to only look.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a scratch script

## Conventions

- New parameter type: class in `src/click/types.py`, `from .types import X as X` in
  `src/click/__init__.py`, `.. autoclass::` in `docs/api.md` (Types) and in the built-in types
  listing of `docs/parameter-types.md` (plus a prose section for anything with options),
  `to_info_dict` case in `tests/test_info_dict.py`, tests in `tests/test_types/test_<Name>.py`,
  a typing check in `tests/typing/`, `versionadded` in the docstring.
- Every change: a bullet in `CHANGES.md` under the top unreleased version (features go in the
  next minor, fixes in the patch release), using `{class}`/`{pr}`/`{issue}` roles.
- Error messages go through `self.fail(...)` with `gettext` `_()` so they become usage errors
  (exit 2, `Invalid value for '--opt': ...`).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Bad command-line input exits 2 with a usage error, never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling does that the new code should and doesn't is a finding.
- Help output (`--help`, `show_default`, range hints) and `to_info_dict` cover the new thing.
- `tests/test_imports.py` ALLOWED_IMPORTS still holds (no new stdlib imports at import time).
