# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Python CLI framework (`src/click`), pytest, mypy + pyright, ruff, Sphinx docs in MyST markdown.

## Conventions

- New parameter type: class in `src/click/types.py` (docstring with `.. versionadded::`), export in
  `src/click/__init__.py` (alphabetical `from .types import X as X`), tests in
  `tests/test_types/test_<Name>.py`, a case in `tests/test_info_dict.py`, `autoclass` in `docs/api.md`
  and in the "Built-in Types Listing" of `docs/parameter-types.md`, plus a section there if it needs prose.
- A bounded type shows its range in help through `Option.get_help_extra` in `src/click/core.py`.
- Changelog: a bullet under the topmost "Unreleased" version in `CHANGES.md`, roles like
  {class}`X`, `{pr}` / `{issue}` reference when known.
- Sphinx isn't in `.venv`; docs build only via `tox -e docs` (CI), so run doc examples by hand.

## Standing criteria

- The existing test suite still passes, and `scripts/check.sh` (pytest, mypy, pyright verifytypes,
  ruff) is green, because CI runs all of them.
- User input errors surface as `BadParameter` / usage errors (exit 2), never a traceback.
- A new public feature follows the Conventions above.
