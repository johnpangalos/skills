# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, CLI framework); src layout, pytest, mypy + pyright.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI typing env)
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_options.py tests/test_arguments.py tests/test_deprecations.py`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a scratch script

## Conventions

- Any user-visible change: entry under the topmost "Unreleased" version in `CHANGES.md`
  (MyST roles `{meth}`, `{class}`, `{pr}`, `{issue}`).
- Deprecation: `DeprecationWarning` with a "will be removed in Click 9.0" style message, an
  entry in `docs/upgrade-guides.md` under "Deprecations", tests in `tests/test_deprecations.py`.
- New public method/attribute: docstring with `.. versionadded::` / `.. versionchanged::` for the
  unreleased version (currently 8.6.0); user docs in the matching `docs/*.md` page.
- Imports of `warnings`/`keyword` etc. inside functions stay local: `tests/test_imports.py`
  holds Click's import footprint to an allow-list.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- No new runtime dependency or module-level stdlib import outside the `tests/test_imports.py`
  allow-list.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Run the suite with `-W error::DeprecationWarning` on the touched test files: Click must not
  trigger its own new deprecation warnings internally.
- A warning whose stacklevel must reach user code (class-definition hooks, helpers): check its
  filename/lineno with a plain subclass, a cooperative `__init_subclass__`, a custom metaclass
  and a `@dataclass(slots=True)` subclass.
