# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI toolkit (`src/click`, Python >= 3.10).

## Checks

- Full (CI's tox `py3.x`, `typing` and `style` envs, run from the project's `.venv`):
  - `.venv/bin/pytest` (pytest config turns every warning into an error)
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: write a script that builds a `@click.command()` and call it with
  `click.testing.CliRunner().invoke(cli, [...])`, or run `.venv/bin/python script.py --help`.

## Conventions

- Any user-visible change: one bullet under the top `## Version X.Y.Z` / `Unreleased` section of
  `CHANGES.md`, using `{class}`/`{meth}` roles and `{pr}`/`{issue}` refs where known.
- New public API on a class: docstring with `.. versionadded::` / `.. versionchanged::`; API docs
  come from `docs/api.md` autodoc, so no manual listing is needed. Only `Parameter` there has
  `:members:`, so a docstring on an `Option`/`Argument` override doesn't render: describe that
  behavior in the narrative docs page too.
- Deprecation: `warnings.warn(..., DeprecationWarning)` saying "is deprecated and will be removed
  in Click 9.0" and what to use instead (`import warnings` locally: `tests/test_imports.py`
  limits Click's import footprint); a bullet in `docs/upgrade-guides.md` under Deprecations; tests
  in `tests/test_deprecations.py`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`, parametrized,
  through `CliRunner` where there is a command-line surface.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version markers, docs,
  changelog); anything the sibling does that the new code should and doesn't is a finding.
- Help output (`--help`) of existing commands is unchanged unless the request says otherwise.
- Option and Argument each get checked: a change to `Parameter` behaves for both, and for a
  user subclass of `Parameter`.
- A new `DeprecationWarning` points at the user's line (Python only shows it by default when
  attributed to `__main__`); a test asserts `filename`/`lineno`. For a warning raised at class
  definition, also check a parent with its own `__init_subclass__` and a custom metaclass.
