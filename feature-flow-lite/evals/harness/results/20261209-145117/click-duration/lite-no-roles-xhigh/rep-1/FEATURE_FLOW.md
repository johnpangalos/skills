# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, a CLI toolkit); Python >= 3.10, src layout.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check` (config has `fix = true`, so it rewrites files)
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
  - Docs (`sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml`, tox `docs` env) and
    codespell (pre-commit) run in CI but are not installed in `.venv`. To build docs, make a
    scratch venv with `.venv/bin/uv venv` and `uv pip install -e . myst-parser
    pallets-sphinx-themes sphinx sphinx-tabs sphinxcontrib-log-cabinet`; offline, the
    intersphinx fetch warning is expected.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: write a script with a `@click.command()` and drive it with `click.testing.CliRunner`,
  or `.venv/bin/python script.py --help`.

## Conventions

- New parameter type: class in `src/click/types.py`, export in `src/click/__init__.py`,
  `autoclass` in `docs/api.md` (Types) and in the "Built-in Types Listing" of
  `docs/parameter-types.md`, a case in `tests/test_info_dict.py`, tests in
  `tests/test_types/test_<ClassName>.py`, an `assert_type` line in `tests/typing/` when it
  narrows a return type, docstring with `.. versionadded::`.
- Changelog: a bullet under the top `## Version X.Y.Z` / `Unreleased` heading of `CHANGES.md`,
  MyST roles such as {class}`Name`, ending with {pr}`N` / {issue}`N` when a number exists.
- Error messages go through `ParamType.fail` with `gettext` `_()`; tests check
  `exc_info.value.message` and, through `CliRunner`, exit code 2.

## Standing criteria

- The existing test suite and every command under Checks still pass.
- A new public feature follows the Conventions above.
- Bad user input reaches the user as a Click usage error (exit code 2, message on stderr),
  never as a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type does that the new code should and doesn't is a finding.
- Options with a range-like type show the range in `--help` (`Option.get_help_extra`).
- With `show_default`, a default is shown in a form the type parses back (`str()` of a
  `timedelta` or `datetime` may not be); check `--help` with a non-string default.
- New imports in `src/click` are allowed by `tests/test_imports.py` (Click keeps imports light).
- Docs examples use `click:example` / `click:run` blocks and only claim behavior a test covers.
