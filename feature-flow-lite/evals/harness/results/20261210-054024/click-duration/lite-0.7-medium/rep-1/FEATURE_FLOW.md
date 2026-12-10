# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, CLI framework); Python >= 3.10, src layout.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy` (strict; covers `src` and `tests/typing`)
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env; plain
  `pyright` already reports errors in untouched files and is not run by CI)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python script.py` with a script that builds a command, or
  `click.testing.CliRunner().invoke(cmd, args)`.

## Conventions

- Changelog: `CHANGES.md`, bullet under the topmost "Unreleased" version for features
  (patch versions take fixes only), Sphinx roles like `{class}` and `{pr}`.
- New parameter type: `src/click/types.py` (with a `*InfoDict` and `to_info_dict` if it
  has options), exported in `src/click/__init__.py`, documented in `docs/api.md` (Types
  autoclass list), `docs/parameter-types.md` (example section + "Built-in Types Listing"),
  `.. versionadded::` in the docstring, tests in `tests/test_types/test_<Name>.py`, a case in
  `tests/test_info_dict.py`, static-typing checks in `tests/typing/typing_*.py`.
- Option help: `Option.get_help_extra` in `core.py` shows a range for range-like types.
- New stdlib imports at `import click` time must be listed in `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Bad user input exits with code 2 and a `Usage`/`Error: Invalid value` message, never a
  traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type (`IntRange`, `DateTime`, ...) does that the new code should and doesn't is
  a finding.
- Docs examples (`click:example` / `click:run`) actually run and show what the prose claims.
