# Feature Flow: Click

## Kind

Library: Python CLI framework (src/click), pytest tests, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`; `.venv/bin/mypy`
- Targeted: `.venv/bin/pytest tests/test_options.py` (or the test file for the module changed)
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner().invoke(cmd, args)`

## Conventions

- New public API or deprecation: code in src/click, `.. versionadded::`/`.. versionchanged::`/`.. deprecated::` in the docstring, entry under the unreleased version at the top of CHANGES.md with `{pr}`/`{issue}` roles, deprecations also in docs/upgrade-guides.md under "Deprecations", tests under tests/ (deprecations in tests/test_deprecations.py).
- Deprecation warnings: `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()`; import `warnings` locally (tests/test_imports.py holds the import footprint).

## Standing criteria

- The existing test suite still passes, with no new warnings in Click's own code paths (pytest runs with warnings as errors).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version directives, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- No Click-internal code path triggers a new DeprecationWarning (grep src/ for the deprecated name).
- A warning raised at class definition (`__init_subclass__`) points at the user's class statement, including under a custom ABCMeta-derived metaclass whose `__new__` calls super directly or through a helper.
