# Feature Flow: Click

## Kind

Library: Python CLI framework (Click), src layout, pytest.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`; `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `click.testing.CliRunner().invoke(cmd, args)` in a scratch script run with `.venv/bin/python`

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`, `autoclass` in `docs/api.md` (Types) and `docs/parameter-types.md` (Built-in Types Listing), tests in `tests/test_types/test_<Name>.py`, info-dict case in `tests/test_info_dict.py`, entry in `CHANGES.md` under the Unreleased version.
- Changelog entries use MyST roles (`{class}`, `{pr}`, `{issue}`) and wrap at ~80 columns.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Bad user input fails with a `BadParameter`/usage error (exit code 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling type does that the new code should and doesn't is a finding.
- Range-like types: help text shows the range the way `IntRange` does; `to_info_dict` and `repr` cover the new attributes.
