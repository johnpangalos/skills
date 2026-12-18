# Feature Flow: Click

## Kind

Library: Python command-line toolkit (`src/click`), pytest tests, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy` (CI also runs `pyright --ignoreexternal --verifytypes click` and a
  `-W` Sphinx docs build via tox)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a probe

## Conventions

- New parameter type: class in `src/click/types.py` (with an `...InfoDict` if it has
  options), re-export in `src/click/__init__.py`, tests in `tests/test_types/test_<Name>.py`,
  an entry in `tests/test_info_dict.py`, `autoclass` in `docs/api.md` and in the listing in
  `docs/parameter-types.md`, `.. versionadded::` in the docstring.
- A bounded type shows its range (and a non-string default) in `--help` through
  `Option.get_help_extra` in `src/click/core.py`; it only knows the types it names.
- Every change: an entry in `CHANGES.md` under the top "Unreleased" version.
- Module-level imports in `click` must stay in `ALLOWED_IMPORTS` in `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Bad user input raises `BadParameter`/`UsageError` (exit code 2, message on stderr), never a
  traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type does that the new code should and doesn't is a finding.
- Help output (`--help`) for an option using the new code reads right.
- Docs sentences are backed by the code and a test.
