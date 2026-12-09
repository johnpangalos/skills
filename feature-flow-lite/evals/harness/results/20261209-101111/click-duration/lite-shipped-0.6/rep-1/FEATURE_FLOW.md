# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), pytest tests, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_<Type>.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner().invoke(cmd, args)`

## Conventions

- New parameter type: class in `src/click/types.py` with a `versionadded` docstring note,
  re-exported in `src/click/__init__.py` (`from .types import X as X`), `to_info_dict` case in
  `tests/test_info_dict.py`, tests in `tests/test_types/test_<Type>.py`, `autoclass` in
  `docs/api.md` and in the "Built-in Types Listing" of `docs/parameter-types.md` (alphabetical),
  changelog bullet under the newest unreleased feature version in `CHANGES.md`.
- Changelog: bullets under `## Version X.Y.0` / `Unreleased`, ending with `{pr}`/`{issue}` refs
  when a number exists; never invent one.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- User input errors surface as `click.BadParameter`/`UsageError` (exit code 2, message on
  stderr), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Parameter types: hostile strings (empty, whitespace, non-ASCII digits, `+`/`_` that `int()`
  accepts, huge values that overflow) end in a usage error, checked through `CliRunner`.
- Docs `click:example` / `click:run` blocks: run each `invoke(...)` through `CliRunner` and
  check the output shows what the prose says (a success where one is meant, not only errors).
