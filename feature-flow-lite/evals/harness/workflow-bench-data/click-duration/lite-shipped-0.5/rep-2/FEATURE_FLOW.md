# Feature Flow: Click

## Kind

Existing codebase of a Python library (Click, a CLI framework); typed (mypy strict, pyright
`--verifytypes`), Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env
  runs it; CI pre-commit also runs codespell, trailing-whitespace and end-of-file-fixer)
- Targeted: `.venv/bin/pytest tests/test_types/test_<Type>.py` (or the one test file touched)
- Run it: write a small script with `@click.command()` and call it with
  `click.testing.CliRunner().invoke(cmd, [...])`, or `.venv/bin/python script.py --help`

## Conventions

- New parameter type: class in `src/click/types.py` (with a `versionadded` docstring note),
  re-export in `src/click/__init__.py` (`from .types import X as X`), `.. autoclass::` in both
  `docs/api.md` (Types section) and the "Built-in Types Listing" in `docs/parameter-types.md`,
  `to_info_dict` covered in `tests/test_info_dict.py`, tests in `tests/test_types/test_<Type>.py`.
- Changelog: a bullet in `CHANGES.md` under the top "Unreleased" version, using MyST roles
  (`{class}`, `{pr}`/`{issue}`).
- New stdlib imports in `click` must be listed in `ALLOWED_IMPORTS` in `tests/test_imports.py`.

## Standing criteria

- The existing test suite and every check above still pass.
- A new public feature follows the Conventions above.
- User errors raise Click exceptions (`BadParameter`/`UsageError`), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Error and help wording matches the sibling's (`{value} is not in the range {range}.`,
  `[range]` in option help).
- Trigger: the diff adds a `click:example`/`click:run` block in docs. Run every invocation as
  written; each must produce the outcome the surrounding text implies.
- Trigger: a new type whose values don't `str()` nicely. Check how its default renders in help
  for single, `multiple=True` and `nargs>1` options, and at a `prompt=True` prompt.
