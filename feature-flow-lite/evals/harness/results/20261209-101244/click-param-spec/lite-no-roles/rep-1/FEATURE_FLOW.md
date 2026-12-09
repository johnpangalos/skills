# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), pytest, mypy + pyright, ruff, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`, `.venv/bin/mypy`
  (CI also runs `pyright --ignoreexternal --verifytypes click` and the docs build via tox)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `click.testing.CliRunner().invoke(cmd, args)` from a scratch script

## Conventions

- Any change: entry under the topmost unreleased `## Version` in `CHANGES.md`, with `{pr}`/`{issue}` refs.
- Deprecation: `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()`, entry in
  `docs/upgrade-guides.md` under "Deprecations", tests in `tests/test_deprecations.py`.
- Parameter/Option/Argument API: tests in `tests/test_options.py` / `tests/test_arguments.py`,
  docstring with `.. versionadded::` / `.. versionchanged::`, prose in `docs/parameters.md`,
  `docs/options.md` or `docs/arguments.md`.

## Standing criteria

- The existing test suite still passes; pytest runs with `filterwarnings = error`, so Click
  itself must not trigger its own deprecation warnings.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives,
  changelog, docs); anything the sibling does that the new code should and doesn't is a finding.
- Options declared with secondary-only (`" /-S"`), slash prefixes (`/debug;/no-debug`) and no
  declarations (`expose_value=False`) still work.
- A warning raised from `__init_subclass__` points at the user's class statement, also with
  `ABCMeta` or a metaclass derived from it (their `__new__` frames sit in between).
