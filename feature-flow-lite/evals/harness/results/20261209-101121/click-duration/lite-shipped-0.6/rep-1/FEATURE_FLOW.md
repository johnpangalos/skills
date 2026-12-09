# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Python CLI framework (src layout, `src/click`), Python 3.10+.

## Checks

- Full: `.venv/bin/pytest -q`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`; `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's typing env)
- Targeted: `.venv/bin/pytest -q tests/test_types/test_<Type>.py`
- Run it: `.venv/bin/python -c 'import click; ...'` with `click.testing.CliRunner().invoke(cmd, [...])`

## Conventions

- New parameter type: class in `src/click/types.py` with a `name`, `__repr__`, `to_info_dict` (+ a `*InfoDict` TypedDict); exported in `src/click/__init__.py` (`from .types import X as X`); tests in `tests/test_types/test_<Type>.py` plus a case in `tests/test_info_dict.py`; docs in `docs/parameter-types.md` (section + "Built-in Types Listing" autoclass) and `docs/api.md` (Types autoclass); `.. versionadded::` in the docstring.
- Changelog: bullet under the top `Unreleased` version in `CHANGES.md`, using `{class}`/`{pr}` roles.
- Pytest runs with `filterwarnings = error`: any warning a test triggers fails it.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Bad user input raises `BadParameter`/`UsageError` (exit code 2 with a usage message), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Help output (`--help`) for an option using the new code looks like the sibling's (metavar, range/default extras).
- Error messages are wrapped in `_()` / `ngettext` like the sibling's.
- Trigger: a parser with more than one branch (e.g. bare value vs. suffixed). Check: each hostile input (Unicode digits, `_`, `+`, whitespace) is tested on every branch; mutate one branch's validation and confirm a test fails.
