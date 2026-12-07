# Feature Flow: click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

library: existing codebase of a Python CLI library (Click), src layout, pytest, mypy, pyright, ruff

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_X.py` (one file), or `.venv/bin/pytest tests/test_x.py -k name`
- Run it: `.venv/bin/python -c "..."` building a `@click.command()` and invoking it with `click.testing.CliRunner().invoke(cmd, [args])`; print `result.output` and `result.exit_code`

## Conventions

- New parameter type: class in `src/click/types.py` (ParamType subclass, `name`, `convert` that
  calls `self.fail(_(...))`, `to_info_dict` override if it has options, `__repr__`), exported in
  `src/click/__init__.py` as `from .types import X as X` (alphabetical), tests in
  `tests/test_types/test_X.py` with parametrized success and failure cases, an entry in
  `tests/test_info_dict.py`, an autoclass in `docs/api.md` and in the alphabetical "Built-in
  Types Listing" of `docs/parameter-types.md`, docstring with `.. versionadded::` for the
  unreleased version.
- Every user-facing change: a bullet at the end of the "Unreleased" top version in `CHANGES.md`,
  MyST roles ({class}`X`), ending with {pr}`N` or {issue}`N` when the number is known.
- Translatable user-facing messages are wrapped in `_()` / `ngettext` from `gettext`.
- A type whose input syntax differs from `str(value)` (timedelta, date-like) also controls how
  `show_default` renders it in help (`core.py` Option.get_help_extra uses `str(default)`); check
  `--help` with a typed default, not only the range bracket.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- pyright `--verifytypes click` stays at 100% type completeness.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Invalid user input produces a Click usage error (exit code 2, "Error: Invalid value for ..."
  on stderr/output), never a Python traceback; probe through `CliRunner`, not only `convert()`.
- Trigger: a type formats values (errors, range, repr) at coarser precision than `convert`
  accepts (e.g. ms formatter, timedelta with microseconds). Probe a value just past a bound at
  sub-unit precision; the message must not read like `1ms is not in the range x<=1ms`.
- Trigger: help shows a typed default next to a range. Probe `--help` with `show_default=True`;
  the default and the range must use the same syntax the option accepts.
