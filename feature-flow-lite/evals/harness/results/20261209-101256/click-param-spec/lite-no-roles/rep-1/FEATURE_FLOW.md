# Feature Flow: Click

## Kind

Library: Python CLI toolkit (`src/click`), pytest, Sphinx/MyST docs.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env, run in CI)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a scratch script.

## Conventions

- Any user-visible change: entry under the topmost `Unreleased` version in `CHANGES.md`,
  using `{class}`/`{meth}` roles and `{pr}`/`{issue}` refs.
- Deprecation: `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()`, bullet under
  "Deprecations" in `docs/upgrade-guides.md`, tests in `tests/test_deprecations.py`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`,
  new public methods get `.. versionadded::` in the docstring.
- pytest runs with `filterwarnings = error`: any warning Click emits internally fails the suite.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version markers, docs,
  changelog); anything the sibling does that the new code should and doesn't is a finding.
- Behavior for `Option`, `Argument` and a bare custom `Parameter` subclass is each checked.
- A warning's location is tested by filename and line number, including through a mixin
  `__init_subclass__` and a custom metaclass (`Parameter` is an ABC).
