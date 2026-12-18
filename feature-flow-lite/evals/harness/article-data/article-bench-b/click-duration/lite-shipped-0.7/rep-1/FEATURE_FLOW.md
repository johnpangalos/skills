# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library: Python command-line toolkit (`src/click`), docs in Sphinx/MyST under `docs/`.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check` (the config sets `fix = true`, so it rewrites files; add
  `--no-fix` for a check-only run)
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy` (covers `src` and `tests/typing`)
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `typing` env)
- CI also runs pre-commit (codespell, trailing whitespace) and `sphinx-build -W`; neither is
  installed in `.venv`, so read new docs text for typos and valid MyST/RST by hand.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a `@click.command()` driven by `click.testing.CliRunner().invoke(cmd, [...])`

## Conventions

- New parameter type: class in `src/click/types.py`, re-export in `src/click/__init__.py`
  (`from .types import X as X`), `.. autoclass::` in `docs/api.md` (Types section) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`, tests in `tests/test_types/test_X.py`,
  an info-dict case in `tests/test_info_dict.py`, `.. versionadded:: 8.x.0` in the docstring.
- Every change: a bullet in `CHANGES.md` under the top "Unreleased" version, using
  `{class}`/`{pr}`/`{issue}` roles.
- User errors are raised through `ParamType.fail()` (a `BadParameter`), never a bare exception.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Invalid user input through a real command exits 2 with `Error: Invalid value ...`, no
  traceback, including overflow and huge inputs.
