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
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), or `.venv/bin/pytest tests/test_types`
- Run it: `.venv/bin/python -c 'import click; ...'` with a small command, or `click.testing.CliRunner().invoke(cmd, args)` and read `result.output` / `result.exit_code`

## Conventions

- New built-in parameter type: class in src/click/types.py (with `.. versionadded::` for the
  unreleased version), re-export `from .types import X as X` in src/click/__init__.py in
  alphabetical order, autoclass block in docs/parameter-types.md "Built-in Types Listing"
  (with `:noindex:`) and in docs/api.md, tests in tests/test_types/test_<Name>.py parametrized
  over (type, value, expect) plus failure cases, its `to_info_dict()` output in
  tests/test_info_dict.py.
- Changelog: CHANGES.md, a `- ` bullet under the topmost unreleased feature version
  (`## Version X.Y.0`), referencing API with `{class}`/`{meth}`/`{attr}` roles.
- Errors in a type's `convert()` go through `self.fail(...)` with a `_()`/`ngettext` message,
  so the CLI prints a usage error and exits 2.
- A type whose bounds should show in `--help` must be added to the `isinstance` check in
  `Option.get_help_extra` (src/click/core.py) and provide `_describe_range()` returning `""` when unbounded.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Invalid user input reaches the user as a Click usage error (exit code 2, `Error: Invalid
  value for ...`), never as a Python traceback.
- New type whose Python value has no parseable `str()` (timedelta, etc.): trigger is a type
  converting to a non-str object; probe `--help` with `default=<python value>, show_default=True`
  and check the shown default is spelled in the type's own input syntax (as the range is).
- Parsers built on `int()`/regex: probe non-ASCII digits, `_` separators, `+` sign, trailing
  `\n`, and 5000-digit strings (int() ValueError) — each must be a usage error, not a traceback.
