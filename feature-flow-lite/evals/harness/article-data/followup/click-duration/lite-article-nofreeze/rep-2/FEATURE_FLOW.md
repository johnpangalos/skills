# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

Library (Python CLI framework), src layout, pytest, mypy strict + pyright, ruff; docs are
Sphinx/MyST markdown in `docs/`.

## Conventions

- New parameter type: class in `src/click/types.py`, re-exported in `src/click/__init__.py`,
  `autoclass` in `docs/api.md` (Types section) and in the "Built-in Types Listing" of
  `docs/parameter-types.md`, tests in `tests/test_types/test_<Name>.py` plus an entry in
  `tests/test_info_dict.py`.
- Every user-facing change: a bullet in `CHANGES.md` under the top version marked "Unreleased",
  ending with `{pr}` or `{issue}` once the number is known.
- Public API gets a `.. versionadded::` / `.. versionchanged::` directive with the unreleased
  version.
- `pyproject.toml` sets ruff `fix = true`, so `ruff check` silently rewrites files; use
  `--no-fix` to check.

## Standing criteria

- The existing test suite still passes and `scripts/check.sh` is green.
- A new public feature follows the Conventions above.
- Bad user input ends in a Click usage error (exit code 2, message on stderr), never a traceback.
