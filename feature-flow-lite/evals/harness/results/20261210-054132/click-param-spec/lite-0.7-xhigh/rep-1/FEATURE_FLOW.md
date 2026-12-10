# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, CLI toolkit); Python >= 3.10, flit build, uv/tox.

## Checks

- Full (from `.github/workflows/tests.yaml`, `pre-commit.yaml` and `[tool.tox]`):
  - `.venv/bin/pytest` (pytest runs with `filterwarnings = error`, so any stray warning fails)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, over `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
  - `.venv/bin/pre-commit run codespell --all-files` (the `style` env also runs codespell)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python script.py` with a small `@click.command()`, or `CliRunner().invoke(cli, args)`.

## Conventions

- Deprecation: `warnings.warn(..., DeprecationWarning, stacklevel=...)` with `import warnings`
  local to the function (`tests/test_imports.py` holds the import footprint); the message says
  "deprecated and will be removed in Click 9.0" and names the replacement. Entry in
  `CHANGES.md` under the top (unreleased) version and in `docs/upgrade-guides.md` under
  "Deprecations"; tests in `tests/test_deprecations.py`.
- New public API: docstring with `.. versionadded::` / `.. versionchanged::`, `CHANGES.md`
  entry with `{class}`/`{meth}`/`{attr}` roles and `{pr}`/`{issue}` refs, docs page under `docs/`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`, driven
  through `CliRunner` where a user would see it.

## Standing criteria

- The existing test suite still passes, with no new warnings (pytest turns them into errors).
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, docs, changelog).
- Anything the sibling (the nearest existing method/attribute/class) does that the new code
  should and doesn't is a finding.
- A `DeprecationWarning` points at the user's line (check `warning.filename`), not at Click or
  the stdlib. `Parameter` is an ABC: a warning from `__init_subclass__` passes through
  `ABCMeta.__new__`, and a `type()`-made subclass gets `abc` as its `__module__`, so check
  both a class statement and a `type()` call.
