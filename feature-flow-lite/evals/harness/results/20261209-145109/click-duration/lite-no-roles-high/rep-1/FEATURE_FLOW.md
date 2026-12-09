# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Click, a Python CLI framework (src layout, `src/click`), Python 3.10+.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict; covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's `tox -e typing` runs it)
  - Docs: CI builds with `sphinx-build -W` (`tox -e docs`); sphinx is not in `.venv`, so check
    roles and directives by eye against neighbouring docs.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a probe file.

## Conventions

- Changelog: `CHANGES.md`, bullet under the topmost `Unreleased` version, Sphinx roles such as
  {class}`Name`, ending in `{pr}`/`{issue}` refs when a number exists.
- New parameter type: class in `src/click/types.py` with a `.. versionadded::` in its docstring,
  re-export in `src/click/__init__.py` (`from .types import X as X`, alphabetical), autoclass in
  `docs/api.md` (Types section) and in the "Built-in Types Listing" of
  `docs/parameter-types.md` (alphabetical), a test module `tests/test_types/test_<Name>.py`, an
  entry in `tests/test_info_dict.py`, and an `assert_type` line in `tests/typing/` when it
  narrows a return type.
- Range-like types show their range in `--help` through `Option.get_help_extra` in
  `src/click/core.py`.
- New imports in `click` must be on `ALLOWED_IMPORTS` in `tests/test_imports.py` (keep imports
  light).

## Standing criteria

- The existing test suite and every Check above still pass.
- A new public feature follows the Conventions above.
- Bad user input fails with a Click usage error (exit code 2, message on stderr), never a
  traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling does that the new code should and doesn't is a finding.
- User-input conversion: empty, whitespace, huge (OverflowError, Python's int digit limit),
  negative, Unicode digits, wrong Python types passed as defaults.
- Python's 4300-digit limit hits `str(int)` as well as `int(str)`: a huge Python `int` default
  must also give `BadParameter`, and a pytest param holding one needs explicit `ids=`.
- Help output, `to_info_dict`, prompts and env var values for anything that adds a type. A
  `show_default` default is rendered with `str()` in `Option.get_help_extra`; if that isn't
  the syntax the type accepts, the help text needs a branch there.
