# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI toolkit (src layout, `src/click`).

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check` (pyproject sets `fix = true`, so this also rewrites files)
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict; covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `typing` env)
  - `.venv/bin/pre-commit run --all-files` (CI `style` env: ruff, codespell, whitespace;
    needs network to install hooks on first run)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a scratch
  script.

## Conventions

- Changelog: a bullet under the top `## Version X.Y.Z` / `Unreleased` heading in `CHANGES.md`,
  using MyST roles (`{class}`, `{meth}`, `{pr}`, `{issue}`).
- New parameter type: class in `src/click/types.py` with a docstring and
  `.. versionadded::`; export in `src/click/__init__.py` (`from .types import X as X`);
  `.. autoclass::` in `docs/api.md` (Types section) and in the alphabetical "Built-in Types
  Listing" of `docs/parameter-types.md`; tests in `tests/test_types/test_<Class>.py`; an entry in
  `tests/test_info_dict.py`; an `assert_type` line in `tests/typing/` for the converted type.
- Range-like types: `Option.get_help_extra` in `src/click/core.py` shows the range in help
  (`[0<=x<=5]`); failures read `<value> is not in the range <range>.`

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Every user input error is a `click.BadParameter`/`UsageError` (exit code 2, message on
  stderr), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling (e.g. `IntRange`, `DateTime`) does that the new code should and doesn't is
  a finding.
- Help output, error wording and `to_info_dict` match the sibling's style.
- Values given from Python (defaults, prompts with `ctx=None`) work as well as strings from the
  command line.
