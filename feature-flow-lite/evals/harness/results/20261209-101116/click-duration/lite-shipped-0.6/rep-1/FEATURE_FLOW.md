# Feature Flow: Click

## Kind

Library (existing codebase): Python CLI framework `click`, src layout, pytest, mypy + pyright, ruff.

## Checks

- Full: `.venv/bin/pytest -q`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`; `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Targeted: `.venv/bin/pytest -q tests/test_types/test_<Type>.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner().invoke(cmd, args)` for a command.

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py` (`from .types import X as X`), tests in `tests/test_types/test_<X>.py`, `to_info_dict` case in `tests/test_info_dict.py`, `.. autoclass::` in both `docs/api.md` (Types) and `docs/parameter-types.md` (Built-in Types Listing), `.. versionadded::` in the docstring, typing check in `tests/typing/`.
- Changelog: a bullet under the top "Unreleased" version in `CHANGES.md`, referring to classes with `{class}` roles.
- Error messages go through `self.fail(...)` with `gettext` `_()` strings, so they surface as `BadParameter` / usage errors (exit code 2).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Every Full check passes.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Bad user input never escapes as a traceback: drive it through `CliRunner` and check exit code 2 and a `Usage:`/`Error:` message.
- Docs: execute every new `click:example` / `click:run` pair by hand; `invoke(...)` must name the function the example defines (the docs build is not in Checks).
