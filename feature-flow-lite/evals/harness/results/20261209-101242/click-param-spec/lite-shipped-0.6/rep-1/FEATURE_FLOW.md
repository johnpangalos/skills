# Feature Flow: Click

## Kind

Existing codebase of a library: Python CLI framework (src layout, `src/click`).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_options.py tests/test_arguments.py -q`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner().invoke(cmd, args)`

## Conventions

- New or changed public API: docstring with `.. versionadded::` / `.. versionchanged::` (next version from CHANGES.md), entry under the unreleased version in `CHANGES.md` with `{pr}`/`{issue}` roles, tests in `tests/test_<module or area>.py`.
- Deprecation: `DeprecationWarning` via `warnings.warn(..., stacklevel=_outside_click_stacklevel())`, `import warnings` local (tests/test_imports.py limits imports), bullet in `docs/upgrade-guides.md` under Deprecations, CHANGES.md entry.
- User-visible parameter behaviour: document in `docs/parameters.md` / `docs/options.md` / `docs/arguments.md`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Click's own code never triggers its own DeprecationWarnings.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version directives, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Warnings point at the user's line (stacklevel), not inside Click.
- Code that walks stack frames to pick a warning's stacklevel must never raise, whatever the frame locals or module globals hold (raising `__iter__`/`__eq__`, `__name__ = None`), and must not skip a user frame by a value-matching heuristic.
