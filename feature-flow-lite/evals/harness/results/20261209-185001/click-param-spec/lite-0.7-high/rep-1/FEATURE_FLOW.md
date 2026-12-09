# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, `src/click`).

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`,
  `.venv/bin/mypy` (CI also runs `pyright --ignoreexternal --verifytypes click` via `tox -e typing`,
  codespell via pre-commit, and the Sphinx docs build with `-W`)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: write a small `@click.command()` script and call it with `CliRunner().invoke(cli, [...])`

## Conventions

- Any user-visible change: an entry under the top (unreleased) version in `CHANGES.md`, MyST
  roles like {class}`Option`, {meth}`...`, {pr}`NNNN`.
- New public API: docstring with `.. versionadded:: X.Y.Z` (`.. versionchanged::` on moved or
  changed API); prose in the matching `docs/*.md` page; `docs/api.md` autoclass picks up members.
- Deprecation: `DeprecationWarning` (warnings imported locally, see `tests/test_imports.py`),
  `stacklevel=_outside_click_stacklevel()` so the warning points at user code; an entry in
  `docs/upgrade-guides.md` under Deprecations; tests in `tests/test_deprecations.py`.
- Tests: `tests/test_<area>.py`, `pytest.mark.parametrize` tables with `pytest.param(..., id=)`;
  pytest runs with `filterwarnings = error`, so any stray warning fails the suite.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Importing click and defining Click's own classes emits no warning.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs, changelog);
  anything the sibling does that the new code should and doesn't is a finding.
- Every user-visible message that names a parameter goes through the same helper, not a mix.
