# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src/click, Python >= 3.10).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), `.venv/bin/pytest tests/test_types` (one package)
- Run it: `.venv/bin/python -c "import click; from click.testing import CliRunner; ..."` (build a command, invoke it with `CliRunner().invoke(cmd, args)`, read `.output` and `.exit_code`)

## Conventions

- New built-in parameter type: class in src/click/types.py, exported in src/click/__init__.py as `from .types import X as X` (alphabetical), tests in tests/test_types/test_<Name>.py with parametrized valid and invalid inputs, a `to_info_dict` entry in tests/test_info_dict.py, an `.. autoclass::` in docs/api.md (types section) and docs/parameter-types.md (Built-in Types Listing, with `:noindex:`), and a `typing.assert_type` line in tests/typing/typing_prompt.py.
- Every user-visible change: a bullet in CHANGES.md under the top "Unreleased" version, ending in a {pr}`NNNN` or {issue}`NNNN` tag.
- Pytest runs with `filterwarnings = error`: a new warning fails the suite.
- A bounded type that is not a `_NumberRangeBase` (e.g. `Duration`) shows `[range]` in help only if it is added to the `isinstance` check in `Option.get_help_extra` (src/click/core.py ~3683) and provides `_describe_range()`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Bad user input to a parameter type exits with code 2 and `Error: Invalid value for ...` from `self.fail`, never a traceback (try overflow, huge digit strings, unicode digits, trailing newline).
- Trigger: a new type whose Python value is not a str/int (timedelta, datetime, ...). Probe `show_default=True` and the range text in `--help`: the shown `str(value)` must be accepted back as input, or the help shows a default the user cannot type (DateTime's does round-trip).
- Trigger: a new type that parses a format. Its invalid-value message (and ideally metavar) should name the accepted format, as DateTime's `does not match the format` message does; a bare `is not a valid X` gives the user no way to fix the input.
