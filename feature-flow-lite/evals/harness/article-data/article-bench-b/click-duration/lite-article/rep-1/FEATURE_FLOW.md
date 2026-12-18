# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Python CLI framework (`src/click`), pytest suite, Sphinx/MyST docs in `docs/`.

## Conventions

- Any user-visible change: a bullet under the topmost "Unreleased" version in `CHANGES.md`,
  MyST roles (`{class}`, `{pr}`, `{issue}`).
- New parameter type: class in `src/click/types.py`, re-exported in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical), `.. autoclass::` in `docs/api.md` (Types section)
  and in the "Built-in Types Listing" of `docs/parameter-types.md` (plus a prose section if it
  has options), an entry in `tests/test_info_dict.py`, tests in `tests/test_types/test_<Name>.py`,
  and an `assert_type` line in `tests/typing/` for the converted value's type.
- New stdlib imports in `src/click` must be in `ALLOWED_IMPORTS` in `tests/test_imports.py`.
- Docstrings carry `.. versionadded:: <unreleased version>` for new public API.

## Standing criteria

- The existing test suite still passes, and `mypy` (strict) and pyright `--verifytypes click`
  stay clean, because Click ships typed public API.
- Bad user input to a command fails as a `UsageError`/`BadParameter` (exit code 2, message on
  stderr), never a traceback.
