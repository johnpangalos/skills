# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, CLI framework); src layout, pytest, mypy strict.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy` (covers `src` and `tests/typing`)
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env; plain
  `pyright` already reports errors in untouched code and isn't part of CI)
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a scratch script that builds a `@click.command()` and calls it with
  `click.testing.CliRunner().invoke(cli, [...])`, run with `.venv/bin/python`.

## Conventions

- New parameter type: class in `src/click/types.py`, re-exported in `src/click/__init__.py`
  (`from .types import X as X`), `autoclass` in `docs/api.md` (Types section) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, `to_info_dict` case in
  `tests/test_info_dict.py`, tests in `tests/test_types/test_<Class>.py`, an `assert_type`
  file in `tests/typing/`.
- Changelog: a bullet under the top `## Version X.Y.Z` / `Unreleased` heading in `CHANGES.md`,
  using MyST roles ({class}`X`, {pr}`N`).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Bad user input raises `BadParameter` (via `ParamType.fail`) so the CLI shows a usage error
  with exit code 2, never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- A range-like type shows its range in `--help` like `IntRange` (`Option.get_help_extra`).
- `convert` accepts a value that is already the converted type and works with
  `param`/`ctx` set to `None` (prompts).
- `show_default` renders a Python default with `str()`; if the type can't parse that string
  back (`timedelta` → `0:01:30`), help shows a value the option rejects. Check it.
