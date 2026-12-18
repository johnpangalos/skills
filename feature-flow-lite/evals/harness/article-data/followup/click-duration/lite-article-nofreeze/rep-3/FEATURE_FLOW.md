# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library (Python CLI framework), src layout, pytest, mypy strict + pyright, ruff, Sphinx/MyST docs.

## Conventions

- New parameter type: class in `src/click/types.py`, export in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical), `.. autoclass::` in `docs/api.md` (Types) and in the
  "Built-in Types Listing" of `docs/parameter-types.md` (plus an example section if it has options),
  `to_info_dict` case in `tests/test_info_dict.py`, tests in `tests/test_types/test_<Name>.py`,
  `.. versionadded::` in the docstring.
- Every change: `CHANGES.md` bullet under the top "Unreleased" version, ending with `{pr}` or
  `{issue}` refs.
- Typing assertions for public return types live in `tests/typing/` (checked by mypy and pyright).

## Standing criteria

- The existing test suite still passes, with warnings as errors (pytest `filterwarnings = error`).
- A bad user value is a usage error (`BadParameter`, exit 2), never a traceback, because Click's
  promise to CLI authors is clean errors.
- A new public feature follows the Conventions above.
