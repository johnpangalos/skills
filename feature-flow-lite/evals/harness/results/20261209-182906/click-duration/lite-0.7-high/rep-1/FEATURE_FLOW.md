# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Python CLI toolkit (`src/click`), pytest, mypy strict, ruff.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/mypy`; `.venv/bin/ruff check`;
  `.venv/bin/ruff format --check` (CI also runs pyright `--verifytypes click` and codespell
  through tox/pre-commit)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: write a small `@click.command()` script outside the repo and run it with
  `.venv/bin/python`, or use `click.testing.CliRunner`

## Conventions

- New parameter type: class in `src/click/types.py`, re-exported in `src/click/__init__.py`
  (`from .types import X as X`), `to_info_dict` entry in `tests/test_info_dict.py`, tests in
  `tests/test_types/test_<Name>.py`, `autoclass` in both `docs/api.md` (Types) and the
  "Built-in Types Listing" of `docs/parameter-types.md`, a typing check in `tests/typing/`.
- Changelog: a bullet under the topmost "Unreleased" version in `CHANGES.md`, referencing
  classes with `{class}` roles; `{pr}`/`{issue}` refs when known.
- User-facing messages go through `gettext` (`_()` / `ngettext`) and fail via
  `ParamType.fail` so they surface as a usage error (exit code 2).
- A type with bounds should show them in `--help` like the range types do
  (`Option.get_help_extra` in `src/click/core.py`).

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Imports stay light: `tests/test_imports.py` allows only the stdlib modules it lists.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog);
  anything the closest sibling does that the new code should and doesn't is a finding.
- Bad input reaches the user as `Error: Invalid value for ...` with exit code 2, never a
  traceback, from the command line, env vars, defaults and prompts.
- Docs examples (`click:example` / `click:run`) actually run.
- A type that calls `int()` on user digits: Python refuses strings over 4300 digits
  (leading zeros count), so very long inputs must give a usage error, not a traceback.
