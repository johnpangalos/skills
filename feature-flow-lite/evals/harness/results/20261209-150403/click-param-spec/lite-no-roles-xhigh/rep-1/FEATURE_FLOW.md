# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Click, a Python (>=3.10) command line toolkit; src layout in `src/click`, pytest.

## Checks

- Full: `.venv/bin/pytest` (pyproject sets `filterwarnings = error`, so any stray warning
  fails a test), `.venv/bin/ruff check`, `.venv/bin/ruff format --check`, `.venv/bin/mypy`.
  CI also runs `pyright --ignoreexternal --verifytypes click`, codespell (pre-commit) and the
  Sphinx build with `-W`. `ruff check` auto-fixes (`fix = true` in pyproject): pass
  `--no-fix` to only report.
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: `.venv/bin/python script.py` with a `@click.command()`, or `CliRunner` from
  `click.testing` in a test.

## Conventions

- Any user-visible change: a bullet under the topmost `Unreleased` version in `CHANGES.md`,
  referencing classes and methods with `{class}` / `{meth}` roles.
- Deprecation: warn with `DeprecationWarning` and a stacklevel that points at the user's code
  (`stacklevel=2` for a property, `_outside_click_stacklevel()` from inside a constructor),
  say what to use instead and that it goes in Click 9.0; a bullet under "Deprecations" in
  `docs/upgrade-guides.md` (a changed behavior or message goes under "Changes"); tests in
  `tests/test_deprecations.py`.
- Parameter behavior: code in `src/click/core.py` (`Parameter`, `Option`, `Argument`), tests
  in `tests/test_options.py` / `tests/test_arguments.py`, docs in `docs/parameters.md` and
  `docs/options.md` / `docs/arguments.md`; the API page autodocs `Parameter` members.
- New or changed public methods get a `.. versionadded::` / `.. versionchanged::` note.
- Stdlib imports that are not on the allow-list in `tests/test_imports.py` (such as
  `warnings`) are imported locally, inside the function that needs them.

## Standing criteria

- The existing test suite still passes, with warnings as errors.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Every `DeprecationWarning` Click raises points at the caller's file, not at Click's or the
  stdlib's. A class-definition hook (`__init_subclass__`) runs under `ABCMeta.__new__`, and
  possibly a custom metaclass, a mixin's `__init_subclass__` or `types.new_class`, so a fixed
  stacklevel is wrong; test all four.
- Options, arguments and both kinds of declarations are covered: `-x`/`--long`, boolean
  `--a/--no-a`, Windows-style `/a;/b`, explicit names, `expose_value=False` with no name.
