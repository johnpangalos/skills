# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase: Python library (Click, CLI toolkit), src layout, pytest, mypy, ruff.

## Checks

- Full:
  - `.venv/bin/pytest -q`
  - `.venv/bin/mypy`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest -q tests/test_options.py` (or the test file for the module changed)
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner().invoke(cmd, args)`

## Conventions

- Any user-visible change: entry under the topmost "Unreleased" version in `CHANGES.md`, using
  MyST roles ({class}`X`, {meth}`X.y`, {pr}`N`, {issue}`N`).
- New public API: docstring with `.. versionadded:: <unreleased version>`; changed API gets
  `.. versionchanged::`; deprecated API gets `.. deprecated::`.
- Deprecation: `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()` (see
  `src/click/core.py`), tests in `tests/test_deprecations.py`, a line under "Deprecations" in
  `docs/upgrade-guides.md`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`; user docs in
  `docs/parameters.md`.
- pytest runs with `filterwarnings = error`: any new warning Click emits internally breaks tests.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog, versionadded).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Docs and CHANGES.md describe a selection rule exactly as the code applies it (e.g. "longest
  prefix", not "longest spelling"); probe a counterexample like `["-ttt", "--t"]`.
- No internal Click code path triggers a newly deprecated API (would fail under `filterwarnings = error`).
