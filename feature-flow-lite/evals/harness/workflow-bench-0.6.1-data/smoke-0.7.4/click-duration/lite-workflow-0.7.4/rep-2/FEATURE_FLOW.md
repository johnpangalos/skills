# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, Python >= 3.10).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's typing env; type completeness must stay 100%)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), `.venv/bin/pytest tests/test_types` (one package)
- Run it: `.venv/bin/python script.py --help` for a script that defines a `@click.command()`, or `click.testing.CliRunner().invoke(cli, [...])` from `.venv/bin/python`

Note: `ruff check` is configured with `fix = true`, so it rewrites files it can fix.

## Conventions

- Changelog: `CHANGES.md`, one `- ` bullet under the topmost `## Version X.Y.Z` / `Unreleased` block (feature work goes in the next minor, e.g. 8.6.0), using MyST roles like {class}`IntRange`, {pr}`NNNN` / {issue}`NNNN` when a number exists.
- New parameter type: class in `src/click/types.py` (docstring with `.. versionadded::`), re-exported in `src/click/__init__.py` as `from .types import X as X` (alphabetical), `.. autoclass::` in `docs/api.md` under "Types" and in the "Built-in Types Listing" of `docs/parameter-types.md` (plus a prose section with a `click:example` when it has options, like "Int and Float Ranges"), tests in `tests/test_types/test_<Name>.py`, an entry in `tests/test_info_dict.py`, a CLI-level error test like `test_uuid_option` in `tests/test_basic.py`.
- Typing: `mypy --strict` over `src` and `tests/typing`; public API must keep pyright verifytypes at 100%.
- Imports: `src/click` may import only the stdlib modules listed in `tests/test_imports.py` ALLOWED_IMPORTS.
- pytest runs with `filterwarnings = error`: any new warning fails the suite.
- A type whose values are not plain numbers formats its own values in errors, help ranges and `repr`; `Option.get_help_extra` in `src/click/core.py` still renders `show_default` with `str(default)`, so a non-str default appears in Python's notation unless the code there handles it.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Errors reach the user as a Click usage error (`Error: Invalid value for '--x': ...`, exit code 2), never a traceback, including for overflowing or non-ASCII input.
- A type that formats values lossily (for example truncating to ms): set a bound below that precision (`min=timedelta(microseconds=1500)`) and pass the truncated value (`1ms`). The error must not contradict itself (`1ms is not in the range x>=1ms.`).
- A new type with `show_default=True` and a default that is already the converted object (`default=timedelta(minutes=5)`): `--help` must show the default in the same notation as the range and the input syntax, not `str()` of the object (`0:05:00`).
- A type that accepts a bare number as text (`"90"`): the same number as a native default (`default=90`) should either convert or be rejected for a stated reason.
