# Feature Flow: click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, Python 3.10+ command-line toolkit (src layout, `src/click`).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), or `-k <name>`
- Run it: `.venv/bin/python -c "import click; ..."` or a script with a `@click.command()` run through `click.testing.CliRunner` / `python script.py --help`

## Conventions

- New parameter type: class in `src/click/types.py` subclassing `ParamType`, with a `<Name>InfoDict` TypedDict and `to_info_dict` when it has options, errors via `self.fail(...)` with `_()`/`ngettext` messages; exported in `src/click/__init__.py` as `from .types import X as X` (alphabetical); `.. autoclass::` with `:noindex:` in the alphabetical list in `docs/parameter-types.md` and in `docs/api.md` types section; tests in `tests/test_types/test_<Name>.py`; info-dict case in `tests/test_info_dict.py`.
- Every user-visible change: a bullet under the topmost `## Version X.Y.Z` / `Unreleased` section in `CHANGES.md`, using MyST roles (`{class}`, `{attr}`, `{meth}`) and ending with `{pr}` or `{issue}`.
- New public API gets a `.. versionadded:: <unreleased version>` line in its docstring.
- `src/click` may import only modules in `ALLOWED_IMPORTS` in `tests/test_imports.py` at import time.
- A type with a `_describe_range()` shows it in `--help` only if `Option.get_help_extra` (src/click/core.py, the `isinstance(self.type, types._NumberRangeBase ...)` check) is widened to include it.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- mypy strict and pyright `--verifytypes click` stay clean (100% type completeness).

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Bad user input to a parameter type exits with code 2 and a `Usage:`/`Error: Invalid value for ...` message, never a traceback (probe through `CliRunner` with `catch_exceptions=False`).
- Trigger: a new error message formats a value that may be a non-string object (a default like `timedelta`, `datetime`). Probe the message with that object as the value; `{value!r}` renders `datetime.timedelta(days=-1, seconds=86399)`, so use the user's string for str input and `str()` for objects.
- Trigger: a type gains a new failure path (range, bounds). Check that the failure has a `CliRunner` test asserting exit code 2 and the full `Error: Invalid value for ...` line, not only a direct `convert()` test.
- Trigger: a parser built on a regex or `int()`. Probe `"5\n"`, `"٥"`, `"1_000"`, and a huge number. Use `fullmatch` with `[0-9]` (not `$`/`\d`) and catch `OverflowError`/`ValueError` from `int()` or the stdlib constructor.
