# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Click, a Python (>=3.10) CLI toolkit, src layout (`src/click`), flit build, uv/tox.

## Checks

- Full (local, from `.venv`):
  - `.venv/bin/pytest`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env runs it after mypy)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
- CI also runs: pre-commit (codespell, trailing whitespace, end-of-file, uv-lock) and the docs
  build `sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml` (sphinx is not in `.venv`).
  To build docs in a sandbox, install the `docs` group into a scratch venv with `.venv/bin/uv`;
  if docs.python.org is unreachable, drop `-W` and ignore only the intersphinx warning.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: write a small `@click.command()` script and drive it with `click.testing.CliRunner`
  or `.venv/bin/python script.py --help`.

## Conventions

- New parameter type: class in `src/click/types.py` with a `name`, `to_info_dict`, `__repr__`
  and a `.. versionadded::` in its docstring; export in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical); `docs/parameter-types.md` (example section and
  the "Built-in Types Listing" autoclass) and `docs/api.md` (autoclass under Types); tests in
  `tests/test_types/test_<Name>.py`, an entry in `tests/test_info_dict.py`, and an
  `assert_type` line in `tests/typing/` when it narrows a return type.
- Changelog: `CHANGES.md`, a bullet under the newest `Unreleased` feature version (8.6.0 now;
  8.5.x is bug fixes), ending in `{pr}`/`{issue}` references when there is a number.
- Error messages go through `ParamType.fail` (a `BadParameter`, exit code 2) and are wrapped in
  `_()`/`ngettext` for translation.

## Standing criteria

- The existing test suite, mypy, pyright `--verifytypes`, ruff check and ruff format pass.
- A new public feature follows the Conventions above.
- Bad command-line input is a Click usage error (exit 2, `Error: Invalid value ...`), never a
  traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding (for a parameter type:
  `to_info_dict`, `__repr__`, metavar, range in `Option` help extra, typing narrowing).
- Docs sentences are backed by the code and by a test.
- Inputs from the command line, env vars, prompts and Python defaults all go through `convert`.
- A type that parses numbers from strings: probe non-ASCII digits (`\d` and `int()` accept
  them), and 5000-digit values both huge and zero-padded (`int()`'s 4300-digit limit counts
  leading zeros); each must be a usage error or the right value, never a traceback.
