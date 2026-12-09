# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Click, a Python CLI toolkit (`src/click`), Python >= 3.10, tested with pytest.

## Checks

- Full:
  - `.venv/bin/pytest` (pyproject sets `filterwarnings = error`: any stray warning fails a test)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, `src` and `tests/typing`)
  - CI also runs `pyright --ignoreexternal --verifytypes click` (tox `typing`) and pre-commit
    (codespell, trailing whitespace, end-of-file); run `.venv/bin/pyright --ignoreexternal
    --verifytypes click` when adding public API.
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `click.testing.CliRunner().invoke(cmd, args)` in a script run with `.venv/bin/python`.

## Conventions

- Any user-visible change: a bullet under the top `## Version X.Y.Z` / `Unreleased` section of
  `CHANGES.md`, using `{class}`/`{meth}`/`{attr}` roles and `{pr}`/`{issue}` references.
- Deprecation: `warnings.warn(..., DeprecationWarning)` naming the removal release ("Click
  9.0") and the replacement; `warnings` is imported locally because `tests/test_imports.py`
  holds Click's import footprint to an allow-list; tests in `tests/test_deprecations.py`; a
  bullet under `### Deprecations` in `docs/upgrade-guides.md` (that file has no
  `currentmodule` and uses plain code spans, not `{attr}`/`{meth}` roles).
- Parameter behavior: `src/click/core.py` (`Parameter`, `Option`, `Argument`), tests in
  `tests/test_options.py` / `tests/test_arguments.py`, prose in `docs/parameters.md`,
  `docs/options.md` or `docs/arguments.md`.
- Public methods and properties get a docstring with `.. versionadded::` /
  `.. versionchanged::` / `.. deprecated::`; `docs/api.md` autodocs `Parameter` with
  `:members:`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above (changelog, docs, versioned docstring).

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings, changelog, upgrade guide).
- Anything the sibling (the closest existing method, property or deprecation) does that the
  new code should and doesn't is a finding.
- A new deprecation warning points at the caller's line (check `warning.filename` and
  `lineno`), and Click itself emits none of it while running a command or rendering help. A
  warning raised from `__init_subclass__` must still point at the `class` statement when a
  custom metaclass adds its own `__new__` frame; a fixed `stacklevel` doesn't.
