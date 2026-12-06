# Feature Flow: Click

## Kind

Existing codebase of a Python library (Click, CLI framework); src layout, pytest, mypy + pyright.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`; `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's tox `typing` env)
- Targeted: `.venv/bin/pytest tests/test_types/test_<Type>.py`
- Run it: write a small script using `@click.command()` and drive it with `click.testing.CliRunner` via `.venv/bin/python`

## Conventions

- New parameter type: class in `src/click/types.py` (with an `<Name>InfoDict` if it has extra attributes), exported in `src/click/__init__.py` (`from .types import X as X`), tests in `tests/test_types/test_<Name>.py`, an info-dict case in `tests/test_info_dict.py`, `docs/api.md` autoclass, `docs/parameter-types.md` section and Built-in Types Listing entry, `CHANGES.md` entry under the unreleased version; range types show their range in `--help` via `Option.get_help_extra` in `src/click/core.py`.
- Changelog entries reference `{class}`/`{pr}` roles in MyST markdown.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Invalid user input raises `click.BadParameter` (a usage error, exit code 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Overflowing or non-ASCII numeric input (`10**30`, Unicode digits, `1_000`) to a parsing type gives a usage error, not a traceback or silent acceptance.
