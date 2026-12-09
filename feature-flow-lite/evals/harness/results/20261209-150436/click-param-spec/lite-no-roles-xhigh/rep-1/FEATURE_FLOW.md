# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Python CLI toolkit (`src/click`), Python >= 3.10, pytest, mypy strict, ruff.

## Checks

- Full: `.venv/bin/pytest` (warnings are errors via `filterwarnings = ["error"]`)
- Full: `.venv/bin/mypy` (strict, over `src` and `tests/typing`)
- Full: `.venv/bin/ruff check` and `.venv/bin/ruff format --check`
- Full (CI `typing` env): `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Full (pre-commit): codespell, trailing whitespace, end-of-file fixer
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a scratch script
- Old vs new: `git archive HEAD src | tar -x -C <scratch>/old`, then run the same script with
  `PYTHONPATH=<scratch>/old/src` and `PYTHONPATH=src` (not `python -I`, which drops PYTHONPATH)

## Conventions

- Any user-visible change: entry under the unreleased version at the top of `CHANGES.md`,
  MyST roles (`{meth}`, `{class}`, `{pr}`, `{issue}`).
- Deprecation: `DeprecationWarning` with "will be removed in Click 9.0" wording, a
  `.. deprecated::` / `.. versionadded::` / `.. versionchanged::` note in the docstring, an
  entry under Deprecations in `docs/upgrade-guides.md`, and a test in
  `tests/test_deprecations.py`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`; prose in
  `docs/parameters.md`, `docs/options.md`, `docs/arguments.md`.
- Warnings raised while declaring parameters use `stacklevel=_outside_click_stacklevel()` so
  they point at user code. It also skips `abc` frames, which sit between a class statement
  and `Parameter.__init_subclass__`; tests assert `record[0].filename == __file__`.

## Standing criteria

- The existing test suite still passes with warnings as errors.
- A new public feature follows the Conventions above (changelog, docs, upgrade guide,
  version directive in the docstring).
- Importing click and declaring ordinary commands emits no warnings.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives,
  changelog, upgrade guide); anything the sibling does that the new code should and doesn't is
  a finding.
- Every deprecation warning points at the user's line (check `warning.filename`), because
  Python hides a `DeprecationWarning` attributed to a library module by default.
- No Click-internal code path still reads a deprecated attribute (pytest runs with
  warnings as errors, but only on the paths tests exercise: grep for it).
