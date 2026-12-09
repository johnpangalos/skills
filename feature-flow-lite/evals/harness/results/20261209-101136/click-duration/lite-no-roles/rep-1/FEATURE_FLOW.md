# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), Sphinx/MyST docs, pytest.

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`,
  `.venv/bin/mypy` (covers `src` and `tests/typing`), `.venv/bin/pyright --ignoreexternal --verifytypes click`
  (CI `typing` env)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a `click.command` driven by `click.testing.CliRunner` in a probe script

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`), tests in `tests/test_types/test_<Name>.py`, an entry in
  `tests/test_info_dict.py`, typing assertions in `tests/typing/typing_<name>.py`, docs in
  `docs/parameter-types.md` (section + "Built-in Types Listing" autoclass) and `docs/api.md`
  (autoclass under Types), `versionadded` in the docstring.
- Changelog: `CHANGES.md` bullet under the topmost "Unreleased" version; features go in the
  minor release (`8.x.0`), fixes in the patch release.
- New runtime imports in `click` must be listed in `tests/test_imports.py` `ALLOWED_IMPORTS`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Bad user input surfaces as a `click.BadParameter`/`UsageError` (exit 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog);
  anything the sibling does that the new code should and doesn't is a finding (info dict,
  repr, help extra such as `range`, metavar, typing).
- Error messages are wrapped in `_()` for gettext like the siblings.
- Parsing integers from user text: inputs over 4300 digits (including leading zeros) make
  `int()` raise `ValueError`, and huge values overflow `timedelta`/`datetime`; both must end in
  `self.fail`, not a traceback.
