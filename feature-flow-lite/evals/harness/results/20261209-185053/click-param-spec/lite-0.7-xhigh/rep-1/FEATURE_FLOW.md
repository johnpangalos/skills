# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python (>= 3.10) command line toolkit, `src/click`.

## Checks

- Full:
  - `.venv/bin/pytest` (pytest runs with `filterwarnings = error`: any stray warning fails)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, over `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's typing job runs it after mypy)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Seeing a test fail by `git stash`-ing `src` can leave stale bytecode (a same-size file
  restored in the same second keeps its old `.pyc`): run with `PYTHONDONTWRITEBYTECODE=1`
  or delete `src/click/__pycache__` before trusting the next run.
- Run it: a scratch script outside the repo that builds a `click.command()` and runs it with
  `click.testing.CliRunner().invoke(cli, [...])`, or `.venv/bin/python script.py --help`.

## Conventions

- Any user-visible change: a bullet under the topmost `## Version X.Y.Z` / `Unreleased` in
  `CHANGES.md`, ending with `{pr}` / `{issue}` refs when a number exists.
- Deprecation: a bullet under `### Deprecations` in `docs/upgrade-guides.md` saying what to use
  instead; the warning says "deprecated and will be removed in Click 9.0" and names the
  replacement; tests in `tests/test_deprecations.py`.
- Warnings raised from inside Click use `stacklevel=_outside_click_stacklevel()` (or a fixed
  level that points at the user's line) and `import warnings` locally: `tests/test_imports.py`
  holds Click's import footprint to an allow-list.
- New public method or attribute: docstring with `.. versionadded::` / `.. versionchanged::`;
  `docs/api.md` picks up `Parameter` members automatically (`:members:`), not `Option`/`Argument`.
- Option behaviour: tests in `tests/test_options.py`; argument behaviour: `tests/test_arguments.py`.

## Standing criteria

- The existing test suite still passes; a test whose expected output changes on purpose is
  updated and the change is named in `CHANGES.md`.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, docstring version notes, changelog,
  upgrade guide); anything the sibling does that the new code should and doesn't is a finding.
- `Option` and `Argument` both covered, plus a direct `Parameter` subclass where the base
  class changes.
- Help output (`--help`, usage line, error messages) for existing commands is unchanged unless
  the request changes it.
- A warning raised while a class is defined (`__init_subclass__`) points at the user's `class`
  line even through a custom metaclass `__new__` or a mixin's `__init_subclass__`; tests
  check the warning's line number, not only its file.
