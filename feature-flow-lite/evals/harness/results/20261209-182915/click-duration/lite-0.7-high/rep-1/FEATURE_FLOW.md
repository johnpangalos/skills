# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, a CLI framework); Python 3.10+, pytest, mypy
strict, ruff.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `typing` env)
  - Docs build (`tox -e docs`, sphinx `-W`) is in CI but sphinx isn't in `.venv`; run docs
    examples by hand with `CliRunner` instead.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a scratch script that builds a `@click.command()` and calls `cli.main([...],
  standalone_mode=True)` or uses `click.testing.CliRunner`.

## Conventions

- Changelog: `CHANGES.md`, a bullet under the top `Unreleased` version, MyST roles
  (`{class}`, `{meth}`, `{pr}`, `{issue}`), wrapped at about 80 columns.
- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`, sorted), `autoclass` in `docs/api.md` (Types section) and in
  the "Built-in Types Listing" of `docs/parameter-types.md` (alphabetical, `:noindex:`),
  `to_info_dict` covered in `tests/test_info_dict.py`, unit tests in `tests/test_types/test_<X>.py`,
  docstring with `.. versionadded::`.
- Range-like types show their range in option help via `Option.get_help_extra` in
  `src/click/core.py`; tests for that live in `tests/test_options.py`.
- `tests/test_imports.py` limits which stdlib modules `import click` may pull in.

## Standing criteria

- The existing test suite and every check above still pass.
- A new public feature follows the Conventions above.
- User-facing failures are `BadParameter`/`UsageError` (exit code 2, message on stderr), never
  a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling (e.g. `IntRange` for a new type) does that the new code should and
  doesn't is a finding.
- Values that arrive as Python objects (defaults, prompts with `ctx=None`) convert as well as
  command-line strings.
- Docs examples (`click:example` / `click:run`) actually run.
- Huge numbers: `int`/`str()`/`repr()` of an int over 4300 digits raises `ValueError`, including
  inside an error message's `{value!r}`; probe Python ints as well as strings.
