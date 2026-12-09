# Feature Flow: Click

## Kind

Library: Python CLI framework (`src/click`), pytest tests, Sphinx/MyST docs.

## Checks

- Full:
  - `.venv/bin/pytest` (pytest config turns every warning into an error)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - CI also runs (via tox) `pyright --ignoreexternal --verifytypes click`, codespell and
    `sphinx-build -W` on the docs; run them when available.
  - Plain `pyright` (no flags) has 5 pre-existing errors in untouched code; CI only runs the
    `--verifytypes` form, which must stay at 100%.
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner` in a probe.

## Conventions

- Any user-visible change: entry under the topmost "Unreleased" version in `CHANGES.md`,
  with a `{pr}`/`{issue}` role when known and `{class}`/`{meth}` roles for API names.
- Deprecation: also a bullet under "Deprecations" in `docs/upgrade-guides.md` saying what to
  use instead; the warning is a `DeprecationWarning` naming the replacement and Click 9.0;
  `warnings` is imported locally (see `tests/test_imports.py`); tests go in
  `tests/test_deprecations.py`.
- New public API on a class: docstring with `.. versionadded::` / `.. versionchanged::`;
  tests in `tests/test_options.py` / `tests/test_arguments.py`; mention in the matching
  `docs/*.md` page.

## Standing criteria

- The existing test suite still passes (warnings are errors, so no new warning may leak
  from Click's own code paths).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives,
  docs, changelog).
- Anything the sibling (Option vs Argument, the other deprecations) does that the new code
  should and doesn't is a finding.
- Grep `src/` for every remaining reader of a deprecated attribute; Click itself must not
  trigger its own deprecation warnings.
- User-facing messages live in `src/click/parser.py` and `exceptions.py` too, not only
  `core.py`; grep all three when a change touches how a parameter is named.
