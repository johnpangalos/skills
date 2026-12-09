# Feature Flow: Click

## Kind

Existing codebase of a library: Python CLI framework (Click), `src/` layout, pytest, mypy + pyright, ruff.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `typing` env)
  - CI also runs pre-commit (codespell, trailing whitespace, end-of-file) and a docs build
    (`sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml`); sphinx is not in `.venv`.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c '...'` with `click.testing.CliRunner`, or a script calling a `@click.command()`.

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`), tests in `tests/test_types/test_<Name>.py`, an entry in
  `tests/test_info_dict.py`, `autoclass` in `docs/api.md` (Types section) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, `.. versionadded::` in the docstring.
- Changelog: one bullet under the top `Unreleased` version in `CHANGES.md`, MyST roles
  (`{class}`, `{pr}`, `{issue}`).
- Range-like types: `Option.get_help_extra` in `src/click/core.py` shows the range in help.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- User input errors surface as `BadParameter`/`UsageError` (exit code 2, message on stderr), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type does that the new code should and doesn't is a finding.
- Error messages are wrapped in `_()` / `ngettext` like the siblings.
- Types that parse numbers: a >4300-digit string makes `int()` raise `ValueError`, and
  `repr()`/`str()` of a huge int does too; both must end as `BadParameter`.
- `tests/test_imports.py` allow-list: no new stdlib imports at `import click` time unless added there.
