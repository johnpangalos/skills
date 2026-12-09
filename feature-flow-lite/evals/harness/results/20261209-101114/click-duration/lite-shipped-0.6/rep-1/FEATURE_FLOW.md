# Feature Flow: Click

## Kind

Library (Python CLI framework), existing codebase.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `typing` env)
- Targeted: `.venv/bin/pytest tests/test_types/test_<Type>.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or a script using `click.testing.CliRunner`

## Conventions

- New parameter type: class in `src/click/types.py` (docstring with `.. versionadded::`), export in
  `src/click/__init__.py` (`from .types import X as X`), tests in `tests/test_types/test_<X>.py`,
  an info-dict case in `tests/test_info_dict.py`, `autoclass` in `docs/api.md` and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, entry under the unreleased version in
  `CHANGES.md`.
- Changelog: bullet under the top `Unreleased` version, MyST roles like {class}`X`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Conversion errors raise `click.BadParameter` via `self.fail(...)`, so a CLI shows a usage
  error with exit code 2 and no traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Run every hostile input through a real command with `CliRunner` and check exit code 2, an
  `Error:` line, and no traceback (`result.exception` is `SystemExit`).
- A type that renders values or bounds in its own syntax (help range, error text, repr): probe
  negative, zero and sub-unit values as bounds and defaults; the text must state the real value.
