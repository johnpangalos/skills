# Feature Flow: Click

## Kind

Existing codebase of a Python library (Click, CLI framework); pytest, mypy strict, ruff.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/mypy`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`
  (CI runs these through tox: `tox run`, `tox run -e typing`; note `ruff check` has `fix = true`)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a scratch script with `@click.command()` invoked through `click.testing.CliRunner`

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`,
  `autoclass` in `docs/api.md` (Types) and in the listing in `docs/parameter-types.md`, an
  entry in `tests/test_info_dict.py`, tests in `tests/test_types/test_<Name>.py`.
- Every user-facing change: bullet under the unreleased version at the top of `CHANGES.md`,
  using `{class}`/`{pr}` roles; `.. versionadded::` in the docstring.
- Range-like types: `Option.get_help_extra` in `src/click/core.py` shows the range in help.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Invalid user input raises `BadParameter` (usage error, exit 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type does (info dict, repr, help range, error wording) that the new code should
  and doesn't is a finding.
- Converting a value that is already the target type (defaults) works.
