# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, `src/click/`).

## Checks

- Full:
  - `.venv/bin/pytest` (pytest runs with `filterwarnings = error`: any stray warning fails)
  - `.venv/bin/ruff check` (pyproject sets `fix = true`, so this rewrites files; add `--no-fix` to only check)
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner().invoke(cli, args)`

## Conventions

- Any user-visible change: entry under the topmost "Unreleased" version in `CHANGES.md`,
  using `{meth}`/`{class}` roles and a `{pr}`/`{issue}` reference.
- Deprecation: `DeprecationWarning` with "is deprecated and will be removed in Click 9.0",
  `stacklevel` pointing at user code (`_outside_click_stacklevel()` in `core.py`), a test in
  `tests/test_deprecations.py`, and a bullet under "Deprecations" in `docs/upgrade-guides.md`.
- `warnings` and `keyword` are imported locally in `core.py`; `tests/test_imports.py` holds
  Click's import footprint to an allow-list.
- Parameter/Option/Argument behaviour: tests in `tests/test_options.py` / `tests/test_arguments.py`;
  user docs in `docs/parameters.md`, `docs/options.md`, `docs/arguments.md`; API docs come from
  docstrings (`docs/api.md` autoclass) with `.. versionadded::`/`.. versionchanged::` notes.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, changelog, docs).
- Anything the sibling (Option vs Argument, or the previous similar method) does that the new
  code should and doesn't is a finding.
- No internal Click code path emits a warning a user didn't cause.
