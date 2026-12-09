# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, CLI toolkit); pytest, mypy strict, ruff.

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`,
  `.venv/bin/mypy` (covers `src` and `tests/typing`; CI runs these through tox and pre-commit)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a scratch script that defines a `@click.command()` and calls it with
  `click.testing.CliRunner().invoke(cmd, [...])`, or `cmd.main([...], standalone_mode=True)`

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical), tests in `tests/test_types/test_<Name>.py`,
  an entry in `tests/test_info_dict.py`, a `tests/typing/typing_<name>.py` with
  `assert_type` on `convert`, `.. autoclass::` in `docs/api.md` and in the built-in types
  listing of `docs/parameter-types.md`, `.. versionadded::` in the docstring.
- Changelog: bullet under the top unreleased `## Version` in `CHANGES.md`, MyST roles
  (`{class}`, `{pr}`, `{issue}`), wrapped at about 80 columns.
- Range-like types: `Option.get_help_extra` in `src/click/core.py` shows the range in help.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Bad user input fails through `ParamType.fail` (a `BadParameter` usage error, exit 2), never a
  traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Errors reach the user as `Error: Invalid value for ...` with exit code 2 under `CliRunner`.
- Values from defaults, envvars and prompts go through the same conversion as argv values.
- Numeric parsing: ints over 4300 digits make `int()`, `str()` and `repr()` raise `ValueError`.
  This includes Python `int` defaults and `{value!r}` in error messages.
