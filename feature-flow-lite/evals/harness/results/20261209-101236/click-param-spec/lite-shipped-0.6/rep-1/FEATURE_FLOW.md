# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), docs in MyST Markdown under `docs/`.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/mypy`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_options.py tests/test_arguments.py tests/test_deprecations.py -q`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a scratch script.

## Conventions

- Public API change or deprecation: `src/click/core.py` with a `.. versionadded::` / `.. versionchanged::` / `.. deprecated::` note in the docstring; `CHANGES.md` entry under the unreleased version (top section) with `{pr}`/`{issue}` roles; deprecations also go in `docs/upgrade-guides.md` under "Deprecations"; tests in `tests/test_options.py`, `tests/test_arguments.py`, `tests/test_deprecations.py`.
- Deprecation warnings: `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()` (or 2 for direct callers); pytest runs with `filterwarnings = error`, so Click must not trigger its own deprecations.
- Modules `keyword` and `warnings` are imported locally (allow-list in `tests/test_imports.py`).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Importing Click and using its own parameters emits no warning.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Tests must pass on Python 3.10 (the minimum): no `match=` on interpreter-worded messages that changed in 3.11+ (e.g. property "has no setter" vs "can't set attribute").
- Changing what a public attribute returns, or making a new name a read-only property on a base class that subclasses may already set, goes in CHANGES.md and the upgrade guide.
- Every place Click read the deprecated attribute is switched; `grep` for it in `src/` finds only the deprecated shim.
