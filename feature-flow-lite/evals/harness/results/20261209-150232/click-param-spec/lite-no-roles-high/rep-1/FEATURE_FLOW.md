# Feature Flow: Click

## Kind

Library: Click, a Python CLI framework (src layout, `src/click/`), Python 3.10+.

## Checks

- Full (CI runs these through tox and pre-commit; locally use the `.venv`):
  - `.venv/bin/pytest`
  - `.venv/bin/mypy` (strict, covers `src` and `tests/typing`)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - CI also runs pyright (basic) and codespell through pre-commit, and a randomized
    parallel pytest run (`tox -e random`); run them when available.
  - `.venv/bin/pyright` reported 5 errors on main as of 8.6.0 dev; compare against that
    baseline rather than expecting zero.
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a test.

## Conventions

- Public API addition or behaviour change: entry in `CHANGES.md` under the top (unreleased)
  version, MyST roles like {meth}`Option.get_help_spec` and {pr}/{issue} refs;
  `versionadded`/`versionchanged`/`deprecated` notes in the docstring.
- Deprecation: `DeprecationWarning` saying what replaces it and that it goes in Click 9.0;
  bullet under "Deprecations" in `docs/upgrade-guides.md`; tests in
  `tests/test_deprecations.py`.
- `warnings` (and other non-allow-listed stdlib modules) is imported locally inside the
  function: `tests/test_imports.py` pins Click's import footprint.
- Parameter behaviour: tests in `tests/test_options.py` / `tests/test_arguments.py`,
  docs in `docs/parameters.md` (API autodoc lives there too).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Every check under Checks passes on the final tree.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version notes,
  changelog, upgrade guide); anything the sibling does that the new code should and doesn't
  is a finding.
- Warnings point at the user's line (`stacklevel`), not at Click's internals.
- Subclasses written by users against the old API keep working.
