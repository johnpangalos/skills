# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI toolkit (src layout, Python >= 3.10).

## Checks

- Full (in order, from `.github/workflows/tests.yaml`, `pre-commit.yaml` and `[tool.tox]`):
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env). Plain
    `pyright` with no flags reports 5 errors that already exist on `main`; CI doesn't run it.
  - Note: `ruff check` here applies fixes in place (`fix = true` in pyproject).
  - Docs build (`sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml`) runs in CI only;
    sphinx isn't in `.venv`, so check RST/MyST syntax by eye against neighboring entries.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python script.py` with a `@click.command()`, or `click.testing.CliRunner`
  in a scratch script.

## Conventions

- New parameter type: class in `src/click/types.py` (with `<Name>InfoDict` if it has
  options, `to_info_dict`, `__repr__`, docstring with `.. versionadded::`), re-export in
  `src/click/__init__.py` (alphabetical `from .types import X as X`), `.. autoclass::` in
  `docs/api.md` (Types section) and in the "Built-in Types Listing" of
  `docs/parameter-types.md`, a case in `tests/test_info_dict.py`, tests in
  `tests/test_types/test_<Name>.py`, an `assert_type` line in `tests/typing/` if it narrows a
  return type.
- A type that bounds values like `IntRange` shows its range in `--help` via
  `Option.get_help_extra` in `src/click/core.py`; tests for that live in `tests/test_options.py`.
- Changelog: a bullet under the topmost `## Version X.Y.Z` / `Unreleased` heading in
  `CHANGES.md`, MyST roles ({class}, {meth}, {pr}, {issue}), wrapped near 80 columns.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- User input errors surface as a `click.BadParameter`/`UsageError` (exit code 2, "Invalid value
  for ..."), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling does that the new code should and doesn't is a finding.
- `convert` accepts a value that is already the target type, and works with `param` and `ctx`
  set to `None` (prompts).
- Error messages are wrapped in `_()`/`ngettext` and match the sibling's wording.
- A type with its own input syntax shows a default given as the converted type in that
  syntax, both in `--help` with `show_default` (`Option.get_help_extra`) and in the prompt
  preview (`termui._build_prompt`), not as `str()` of the value.
