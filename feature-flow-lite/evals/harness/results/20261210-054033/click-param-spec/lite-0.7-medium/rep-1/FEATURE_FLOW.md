# Feature Flow: Click

## Kind

Existing codebase of a library: Python CLI framework (`src/click`).

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`, `.venv/bin/mypy`
- Targeted: `.venv/bin/pytest tests/test_options.py -q`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a scratch script

## Conventions

- Public API change or deprecation: `src/click/core.py` (with `versionadded`/`versionchanged`
  in the docstring), entry under the unreleased version at the top of `CHANGES.md` with a
  `{pr}`/`{issue}` ref, a bullet under "Deprecations" in `docs/upgrade-guides.md`, and the
  matching docs page under `docs/`.
- Tests: `tests/test_options.py`, `tests/test_arguments.py`, deprecations in
  `tests/test_deprecations.py`; plain pytest functions, `pytest.mark.parametrize` tables.
- Deprecation warnings use `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()`
  so they point at user code.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- The full Checks pass on the final tree.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs,
  changelog, upgrade guide); anything the sibling does that the new code should and doesn't is
  a finding.
- Deprecation warnings point at the user's file, not at Click's internals. A warning raised
  at class definition (`__init_subclass__`) must also get past `ABCMeta.__new__` and any user
  metaclass `__new__`; test it with a custom metaclass.
