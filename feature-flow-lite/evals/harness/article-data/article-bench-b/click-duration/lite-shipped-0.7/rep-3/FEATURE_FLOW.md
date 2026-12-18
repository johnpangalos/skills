# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, `src/click`).

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
- Plain `.venv/bin/pyright` (not run by tox) reports 5 errors already on the untouched tree;
  compare against that baseline instead of expecting zero.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a scratch script that builds a `@click.command()` and calls it, or
  `click.testing.CliRunner().invoke(cmd, args)`

## Conventions

- New parameter type: class in `src/click/types.py`, export in `src/click/__init__.py`
  (`from .types import X as X`), `.. autoclass::` in both `docs/api.md` (Types section) and the
  "Built-in Types Listing" in `docs/parameter-types.md`, a `to_info_dict` entry in
  `tests/test_info_dict.py`, tests in `tests/test_types/test_<Name>.py`.
- Every user-visible change: a bullet in `CHANGES.md` under the top "Unreleased" version,
  using `{class}`/`{pr}` roles.
- Allowed stdlib imports at `import click` time are pinned in `tests/test_imports.py`.

## Standing criteria

- The existing test suite, ruff, mypy (strict) and pyright still pass.
- A new public feature follows the Conventions above.
- Bad user input raises `click.BadParameter` (usage error, exit code 2), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Error messages go through `self.fail(...)` with `_()` for translation.
- Help output (`--help`) and `to_info_dict` still work with the new code.
