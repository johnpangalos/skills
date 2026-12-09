# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library (Python CLI framework), existing codebase; Python >= 3.10, typed (mypy strict, pyright).

## Checks

- Full (from `.venv`): `.venv/bin/pytest`, `.venv/bin/ruff check`, `.venv/bin/ruff format --check`,
  `.venv/bin/mypy`, `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing`
  env), `.venv/bin/pre-commit run --all-files` (tox `style`: ruff, codespell, whitespace).
  Docs build (`sphinx-build -W`, tox `docs`) needs the `docs` dependency group.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c 'import click; ...'` or `click.testing.CliRunner().invoke(cmd, args)`.

## Conventions

- Changelog: `CHANGES.md`, bullet under the top `Unreleased` version, MyST roles
  (`{class}`, `{pr}`, `{issue}`).
- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`), `autoclass` in `docs/api.md` (Types) and in the listing in
  `docs/parameter-types.md`, `to_info_dict` case in `tests/test_info_dict.py`, tests in
  `tests/test_types/test_<Type>.py`, `.. versionadded::` in the docstring.
- A range-bounded type shows its range in option help (`Option.get_help_extra`, `core.py`).
- A CLI test feeding a value that starts with `-` passes it as `--opt=value`; as a positional
  argument Click parses it as an unknown option.
- Conversion errors go through `ParamType.fail` (-> `BadParameter`, exit 2), messages wrapped
  in `_()` / `ngettext`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Every bad user input ends in a `BadParameter`/`UsageError`, never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type does that the new code should and doesn't is a finding.
- `src/click` imports only modules in `tests/test_imports.py` `ALLOWED_IMPORTS`.
- Public API stays fully typed (`pyright --verifytypes click`).
