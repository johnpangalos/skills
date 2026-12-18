# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a Python library (Click, CLI framework); pytest, mypy + pyright, ruff, Sphinx docs (MyST markdown).

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `typing` env)
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Docs: `sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml` (CI `docs` env; Sphinx is not in `.venv`, so run doc examples by hand with `CliRunner`)
- Run it: `.venv/bin/python -c 'import click; ...'` or a small script using `click.testing.CliRunner`

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`,
  `to_info_dict` and a case in `tests/test_info_dict.py`, tests in
  `tests/test_types/test_<Name>.py`, `autoclass` in `docs/api.md` (Types) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, a `click.prompt` typing assertion in
  `tests/typing/typing_prompt.py`, `.. versionadded::` in the docstring.
- Changelog: bullet under the top `## Version X.Y.Z` / `Unreleased` heading in `CHANGES.md`,
  using MyST roles (`{class}`, `{pr}`, `{issue}`).
- Imports at runtime must stay within `ALLOWED_IMPORTS` in `tests/test_imports.py`.

## Standing criteria

- The existing test suite and every check above still pass.
- A new public feature follows the Conventions above.
- User input errors surface as `BadParameter`/usage errors (exit code 2, message on stderr), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling (e.g. `IntRange`, `DateTime`) does that the new code should and doesn't is a finding.
- Values that overflow Python/stdlib types (huge integers, `timedelta` limits) give a usage error.
- A new type's values show up in `--help` the way a user would type them: range text (`Option.get_help_extra`) and `show_default` text.
