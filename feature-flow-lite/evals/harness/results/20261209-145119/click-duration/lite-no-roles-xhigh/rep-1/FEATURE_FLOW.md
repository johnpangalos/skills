# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Click, a Python (>=3.10) command-line interface toolkit, `src/` layout, flit build.

## Checks

- Full (from `.github/workflows/tests.yaml`, `pre-commit.yaml` and `[tool.tox]`):
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, over `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (keep "Type completeness score:
    100%"; plain `pyright` has pre-existing errors and is not a gate)
  - Docs build (`sphinx-build -W`) runs in tox `docs`; sphinx is not in `.venv`. Build it in a
    scratch venv: `uv export --frozen --no-hashes --only-group docs --no-emit-project`, install
    that plus `-e .`, then `sphinx-build -E -b dirhtml docs <out>` (intersphinx can't reach
    docs.python.org from a sandbox; that one warning is expected).
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `click.testing.CliRunner().invoke(cmd, args)` in a test, or a script run with
  `.venv/bin/python`.

## Conventions

- New parameter type: class in `src/click/types.py`; re-export in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical); entry in `docs/api.md` (Types section) and in
  `docs/parameter-types.md` (Built-in Types Listing, and an example section if it has
  options); `to_info_dict` case in `tests/test_info_dict.py`; tests in
  `tests/test_types/test_<ClassName>.py`; a `tests/typing/typing_*.py` `assert_type` check
  for the converted value type.
- Every user-visible change: one bullet in `CHANGES.md` under the top "Unreleased" version,
  using MyST roles (`{class}`, `{meth}`, `{pr}`, `{issue}`).
- Docstrings carry `.. versionadded::` / `.. versionchanged::` for public API.
- New stdlib imports at click import time must be in `ALLOWED_IMPORTS` in
  `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- User errors surface as `BadParameter`/`UsageError` (exit code 2, message on stderr), never
  a traceback; messages go through `gettext` `_()`.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Type checks: mypy strict and pyright verifytypes completeness stay clean.
- Values that are already the converted type pass through `convert` (defaults, prompts),
  and `convert` works with `param` and `ctx` as `None`.
- Help text: a typed default shows with `show_default=True` in the form a user would type it
  (see the `enum.Enum` and `Duration` branches in `Option.get_help_extra`), and range text
  matches the type's error messages.
