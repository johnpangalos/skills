# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Python CLI framework (`src/click`), pytest tests, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy` (covers `src` and `tests/typing`). CI also runs `pyright --ignoreexternal
  --verifytypes click`, codespell and the docs build (`sphinx-build -E -W`) through tox.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a `@click.command()` driven with `click.testing.CliRunner().invoke(cmd, args)`.

## Conventions

- New parameter type: class in `src/click/types.py` (docstring with `.. versionadded::`),
  re-exported in `src/click/__init__.py` (`from .types import X as X`), `autoclass` in
  `docs/api.md` (Types) and in the listing of `docs/parameter-types.md`, an entry in
  `tests/test_info_dict.py`, tests in `tests/test_types/test_<Name>.py`.
- Changelog: a bullet under the top `Unreleased` version in `CHANGES.md`, using MyST roles
  (`{class}`, `{pr}`, `{issue}`).
- A new stdlib import in `src/click` must be in `ALLOWED_IMPORTS` of `tests/test_imports.py`.
- Range-like types: `Option.get_help_extra` in `src/click/core.py` shows a `range` help extra
  for `types._NumberRangeBase`; a new bounded type decides whether it joins it.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- User input errors surface as `BadParameter`/`UsageError` (exit code 2, message on stderr),
  never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Parsers: Unicode digits, surrounding whitespace, trailing newline (`$` vs `fullmatch`),
  huge numbers (`OverflowError`, int string-digit limit) all fail as usage errors.
- Values arriving as Python objects (defaults, `envvar`, prompts) go through `convert` too;
  calling `str()` on an int default with more than 4300 digits raises `ValueError`.
