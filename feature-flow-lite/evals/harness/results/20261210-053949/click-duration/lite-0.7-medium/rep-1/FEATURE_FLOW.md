# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), Sphinx/MyST docs in `docs/`.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `tox -e typing`)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c` with a small `@click.command()`, or `click.testing.CliRunner`

## Conventions

- Changelog: `CHANGES.md`, bullet under the top `Unreleased` version, MyST roles
  (`{class}`, `{pr}`), wrapped at ~80 columns.
- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical), `.. autoclass::` in `docs/api.md` (Types)
  and in the built-in listing of `docs/parameter-types.md`, `to_info_dict` case in
  `tests/test_info_dict.py`, tests in `tests/test_types/test_<Name>.py`, typing checks in
  `tests/typing/typing_<name>.py`, docstring with `.. versionadded::`.
- A range-like type also shows its range in option help (`Option.get_help_extra` in
  `src/click/core.py`).

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Invalid user input raises `BadParameter` (usage error, exit 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog);
  anything the sibling type does that the new code should and doesn't is a finding.
- Error messages are translatable (`_()` / `ngettext`) like the siblings.
- Overflow and huge inputs on anything that parses numbers.
- `show_default` renders a non-string default with `str()`; check that a new type's
  values don't show in help as text the type itself rejects.
