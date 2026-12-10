# Feature Flow: Click

## Kind

Library: Python CLI toolkit (Click), src layout, pytest, Sphinx docs in MyST markdown.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `tox -e typing`)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c 'import click; ...'` with `click.testing.CliRunner`, or a
  script with an `@click.command()` run as `.venv/bin/python script.py --help`.

## Conventions

- Changelog: `CHANGES.md`, bullet under the topmost "Unreleased" version, `{pr}`/`{issue}` roles
  and `{class}` roles for API names.
- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical), `.. autoclass::` in `docs/api.md` and in the
  "Built-in Types Listing" of `docs/parameter-types.md` (alphabetical), a prose section in
  `docs/parameter-types.md` when it has options, a case in `tests/test_info_dict.py`, tests in
  `tests/test_types/test_<Name>.py`. Docstrings carry `.. versionadded::`.
- New stdlib import in `click`: must be in `ALLOWED_IMPORTS` in `tests/test_imports.py`.
- Option help shows a type's range via `Option.get_help_extra` (`core.py`), which checks
  `isinstance(self.type, types._NumberRangeBase)`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Bad user input raises `BadParameter` (via `self.fail`), so the CLI prints a usage error and
  exits 2, never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling (e.g. `IntRange`, `DateTime`) does that the new code should and doesn't is a
  finding.
- Every exception the conversion can raise on user input (`ValueError`, `OverflowError`,
  `TypeError`) is turned into a usage error.
- Values that arrive already converted (defaults, prompts with `default=`) still convert.
- A new type's value renders in `--help` (`show_default=True`, range) in the syntax users type,
  not as `str()` of the Python object (`Option.get_help_extra` uses `str(default_value)`).
