# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python (>=3.10) CLI toolkit, source in `src/click/`.

## Checks

- Full:
  - `.venv/bin/pytest` (pytest config sets `filterwarnings = error`: any stray warning fails)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `typing` env)
  - pre-commit also runs codespell, trailing-whitespace and end-of-file-fixer
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python script.py` with a `@click.command()`, or `click.testing.CliRunner`
  in a scratch script.

## Conventions

- Any user-visible change: an entry under the top (unreleased) version in `CHANGES.md`,
  `{pr}`/`{issue}` roles for references, `{class}`/`{meth}` for API names.
- Deprecation: `DeprecationWarning` naming the replacement and "Click 9.0"; a bullet under
  "Deprecations" in `docs/upgrade-guides.md`; tests in `tests/test_deprecations.py`. Warnings
  raised from Click code use `stacklevel=_outside_click_stacklevel()` so they point at user code.
- New `Parameter`/`Option`/`Argument` API: docstring with `.. versionadded::` (autodoc'd from
  `docs/api.md`), tests in `tests/test_options.py` / `tests/test_arguments.py`, prose in
  `docs/parameters.md` or `docs/options.md`/`docs/arguments.md`.
- `warnings` and `keyword` are imported locally: `tests/test_imports.py` pins Click's import
  footprint.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version markers,
  changelog, upgrade guide); anything the sibling does that the new code should and doesn't
  is a finding.
- Behavior is the same for `Option` and `Argument` where both share a reason for it, and a
  custom `Parameter` subclass (Click supports subclassing) still works.
- A warning raised from `__init_subclass__` points at the class statement, also through a
  mixin's `__init_subclass__` or a metaclass `__new__` (`Parameter` is an `ABC`); check
  `w.filename`/`w.lineno`, not just that it warned.
