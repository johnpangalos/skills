# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, Python CLI framework (src/click, pytest).

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`, `.venv/bin/mypy`
  (CI also runs `pyright --verifytypes click` and a `-W` docs build via tox when available)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: write a small `@click.command()` script and call it, or `CliRunner().invoke(cli, args)`

## Conventions

- Public API change or deprecation: entry under the unreleased version at the top of
  `CHANGES.md` (MyST roles like {meth}`Option.x`, {pr}`N`), a bullet under "Deprecations" in
  `docs/upgrade-guides.md`, `.. versionadded::`/`.. deprecated::` in the docstring.
- Parameter behavior: tests in `tests/test_options.py`, `tests/test_arguments.py`; deprecations
  in `tests/test_deprecations.py`.
- `warnings` and `keyword` are imported locally inside functions: `tests/test_imports.py`
  holds Click's import footprint to an allow-list. Runtime warnings use
  `stacklevel=_outside_click_stacklevel()`.
- pytest runs with `filterwarnings = error`, so any new warning Click emits internally fails
  the suite.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives,
  changelog, upgrade guide); anything the sibling does that the new code should and doesn't is
  a finding.
- Options and Arguments both: a change to `Parameter` is checked against both subclasses and a
  user-defined `Parameter` subclass.
