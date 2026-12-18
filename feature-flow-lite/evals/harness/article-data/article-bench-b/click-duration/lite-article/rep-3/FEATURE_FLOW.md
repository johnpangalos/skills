# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh and the reviewer's checklist in REVIEW.md. Keep it short. -->

## Kind

Library: Python CLI framework (src layout, `src/click`), pytest, mypy strict + pyright, ruff, Sphinx/MyST docs.

## Conventions

- New parameter type: class in `src/click/types.py`, re-exported in `src/click/__init__.py`
  (`from .types import X as X`), `autoclass` in `docs/api.md` (Types section) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, a prose section there if it has options,
  tests in `tests/test_types/test_<Class>.py`, an `assert_type` file in `tests/typing/`, and a
  `.. versionadded::` in its docstring.
- Range-like types: `Option.get_help_extra` in `src/click/core.py` shows the range in help.
- Changelog: `CHANGES.md`, one bullet under the topmost "Unreleased" version (new features go in
  the minor release), using MyST roles ({class}, {pr}, {issue}).
- `ruff check` has `fix = true` in pyproject, so it rewrites files; use `--no-fix` to only check.

## Standing criteria

- The existing test suite still passes (`scripts/check.sh`), because users pin minor versions.
- Errors a user can cause on the command line are `BadParameter`/`UsageError` (exit 2), never a
  traceback.
- A new public feature follows the Conventions above.
