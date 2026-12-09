# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Click, a Python CLI framework (src/click), pytest suite, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy` (CI also runs pyright and codespell via tox/pre-commit)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: write a small script in the scratchpad and use `click.testing.CliRunner`

## Conventions

- Any user-visible change: entry under the topmost unreleased version in `CHANGES.md`,
  using `{pr}`/`{issue}`/`{meth}`/`{class}` roles.
- Deprecation: `DeprecationWarning` saying it "will be removed in Click 9.0" and what to use
  instead; entry in `docs/upgrade-guides.md` under "Deprecations"; test in
  `tests/test_deprecations.py`. pytest runs with `filterwarnings = error`, so Click's own code
  must never trigger its deprecations.
- Imports of `warnings` and other non-allow-listed stdlib modules in `src/click` are local
  (`tests/test_imports.py` holds the import footprint).
- New public method/attribute: docstring with `.. versionadded::` /
  `.. versionchanged::` for the unreleased version.
- Parameter behaviour: tests in `tests/test_options.py` / `tests/test_arguments.py`; user docs in
  `docs/parameters.md`, `docs/options.md`, `docs/arguments.md`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version markers, docs,
  changelog); anything the sibling does that the new code should and doesn't is a finding.
- Behaviour holds for both `Option` and `Argument`, including bool flags with secondary
  opts, slash-prefixed options, `expose_value=False` parameters and user subclasses.
- A warning's `stacklevel` names the user's file, also through mixins and custom metaclasses
  (check `record[0].filename == __file__` in the test).
