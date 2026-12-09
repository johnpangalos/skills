# Feature Flow: Click

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, `src/click`).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Full (CI typing env, if installed): `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner().invoke(cli, [...])`

## Conventions

- Any user-visible change: one bullet under the top `Unreleased` version in `CHANGES.md`,
  using `{meth}`/`{class}`/`{attr}` roles, with `{pr}`/`{issue}` refs when known.
- Deprecation: `DeprecationWarning`, wording "deprecated and will be removed in Click 9.0",
  a bullet in `docs/upgrade-guides.md` under "Deprecations" with a migration hint, tests in
  `tests/test_deprecations.py`. Imports of `warnings` are local (see `tests/test_imports.py`).
- New public method/attribute: docstring with `.. versionadded:: <unreleased version>`;
  changed behavior gets `.. versionchanged::`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`.
- pytest runs with `filterwarnings = error`: any warning Click emits internally fails tests.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings, versionadded, CHANGES.md,
  upgrade guide); anything the sibling does that the new code should and doesn't is a finding.
- Click's own code never triggers its own deprecation warnings (grep `src/` for the old name).
- Both `Option` and `Argument` are covered, plus a user subclass of each.
- A warning raised at class definition (`__init_subclass__`) points at the class statement even
  through `ABCMeta`, a user metaclass and a mixin `__init_subclass__`; test filename and line.
