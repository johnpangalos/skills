# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, a CLI framework); pytest, mypy strict, pyright, ruff.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy` (covers `src` and `tests/typing`); CI also runs
  `pyright --ignoreexternal --verifytypes click` (tox `typing` env) and pre-commit (tox `style`).
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a scratch script with `@click.command()` invoked via `click.testing.CliRunner`.

## Conventions

- New parameter type: class in `src/click/types.py`; re-export in `src/click/__init__.py`;
  `autoclass` in `docs/api.md` (Types) and in the listing of `docs/parameter-types.md`, plus an
  example section there if it has options; tests in `tests/test_types/test_<Name>.py`; an entry
  in the `tests/test_info_dict.py` type table; `assert_type` checks in
  `tests/typing/typing_<name>.py`; `.. versionadded::` in the docstring.
- Changelog: bullet under the topmost `Unreleased` version in `CHANGES.md`, `{class}`/`{pr}` roles.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- User input errors surface as `BadParameter`/usage errors (exit code 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Range-like types: the range shows in `--help` (`Option.get_help_extra`) like `IntRange`.
