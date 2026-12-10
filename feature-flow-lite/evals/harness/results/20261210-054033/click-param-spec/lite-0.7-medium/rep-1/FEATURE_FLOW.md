# Feature Flow: Click

## Kind

Library: Python command-line toolkit (`src/click`), pytest suite, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`,
  `.venv/bin/mypy`, `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
- Not runnable from `.venv`: the docs build (`sphinx-build -W`, tox `docs` env) and
  `pytest-randomly`; say so in the report when docs change.
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `CliRunner` in a scratch script

## Conventions

- Public API change: `src/click/core.py` with `.. versionadded::`/`.. versionchanged::` in the
  docstring, an entry under the unreleased version at the top of `CHANGES.md` (MyST roles like
  {meth}`Option.x`, {pr}`N`), tests in `tests/test_options.py` / `tests/test_arguments.py`.
- Deprecation: also `docs/upgrade-guides.md` under "Deprecations", and a test in
  `tests/test_deprecations.py`. pytest runs with `filterwarnings = error`, so any warning Click
  emits during the suite fails a test.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- A deprecation warning points (via `stacklevel`) at the user's code, not at Click.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives,
  changelog, docs); anything the sibling (`Option` vs `Argument`) does that the new code
  should and doesn't is a finding.
- A warning raised from `__init_subclass__` must still point at the class statement when the
  subclass uses a custom metaclass (a fixed `stacklevel` doesn't).
