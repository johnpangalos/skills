# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, a CLI toolkit); Python >= 3.10, pytest, mypy
strict, pyright, ruff, Sphinx/MyST docs.

## Checks

- Full:
  - `.venv/bin/pytest` (warnings are errors; `-m 'not stress'` by default)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's typing env runs it after mypy)
  - codespell and the other pre-commit hooks (`tox -e style`; needs network to install hooks)
  - Docs: `sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml` (`tox -e docs`; Sphinx is
    not in `.venv`). Offline, `uv run --locked --no-default-groups --group docs sphinx-build
    -E -q -b dirhtml docs <out>` (adds the docs group to `.venv`); without network the only
    allowed warning is the intersphinx inventory fetch, so drop `-W` and read the warnings.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a script using `click.testing.CliRunner`, or `.venv/bin/python -c "import click; ..."`

## Conventions

- New parameter type: class in `src/click/types.py` (docstring with `.. versionadded:: X.Y.Z`,
  a `__repr__`, an `...InfoDict` and `to_info_dict` when it takes options), re-exported in
  `src/click/__init__.py` (`from .types import X as X`, alphabetical), `docs/api.md` Types
  autoclass, `docs/parameter-types.md` (example section and the Built-in Types Listing),
  tests in `tests/test_types/test_<Name>.py`, a case in `tests/test_info_dict.py`, and
  `assert_type` checks in `tests/typing/` for the converted value type.
- Range-like types: `Option.get_help_extra` in `src/click/core.py` decides which types show
  their range in `--help`.
- Changelog: a bullet in `CHANGES.md` under the top Unreleased version (features go in the
  minor x.y.0, fixes in x.y.z), using MyST roles ({class}`X`, {pr}`N`, {issue}`N`).
- User-facing messages go through `gettext` (`_()` / `ngettext`) and are raised with
  `ParamType.fail`, so the user sees a usage error (exit 2), not a traceback.
- In tests, an option's conversion error prints `Error: Invalid value for '--opt': <msg>`,
  but a `click.prompt` conversion error prints `Error: <msg>` and asks again.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.
- Bad user input to any type or option fails with `BadParameter` / `UsageError`, never an
  uncaught exception.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling does that the new code should and doesn't is a finding.
- A new module-level stdlib import is in `ALLOWED_IMPORTS` in `tests/test_imports.py`.
- New public API passes `pyright --verifytypes click` (complete annotations).
- Values from the command line, env vars, prompts (`param`/`ctx` are `None`) and Python
  defaults all go through `convert`; check each.
- `show_default=True` prints `str(default)`: if the type's Python value prints differently
  from what the user types (e.g. `timedelta` as `0:01:30`), `Option.get_help_extra` needs a
  branch so the help shows a value the type accepts.
