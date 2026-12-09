# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python (>=3.10) CLI toolkit, `src/` layout, typed
(`py.typed`, mypy strict, pyright `--verifytypes`).

## Checks

- Full (from `.github/workflows/tests.yaml`, `pre-commit.yaml` and `[tool.tox]`):
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
  - pre-commit also runs codespell and whitespace/EOF fixers; docs build is
    `sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml` (sphinx is not in `.venv`)
  - Docs without network: make a scratch venv with the `docs` group plus `uv pip install .`
    (conf.py needs Click's package metadata), build without `-W`, and treat only the
    intersphinx inventory warning as expected; `click:run` blocks execute at build time.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a `@click.command()` driven by `click.testing.CliRunner().invoke(cmd, args)`,
  or `.venv/bin/python script.py --help`

## Conventions

- New parameter type: class in `src/click/types.py` (error via `self.fail`, `__repr__`,
  `to_info_dict`), export in `src/click/__init__.py` (sorted `from .types import X as X`),
  `docs/api.md` Types section, `docs/parameter-types.md` (example section and the Built-in
  Types Listing), tests in `tests/test_types/test_<Name>.py`, an entry in
  `tests/test_info_dict.py`, and typing checks in `tests/typing/` when the return type matters.
- Changelog: `CHANGES.md`, a bullet under the topmost `Unreleased` version, Sphinx roles
  (`{class}`, `{meth}`) and an `{issue}`/`{pr}` ref when one exists.
- Docstrings carry `.. versionadded:: X.Y.Z` / `.. versionchanged::` for public API.
- Range-like types show their bounds in `--help` through `Option.get_help_extra`
  (`src/click/core.py`).

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Bad user input fails with `BadParameter` (exit code 2, `Error: Invalid value for ...` on
  stderr), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling does that the new code should and doesn't is a finding.
- Every docs sentence and example is backed by code and runs as written.
- Hostile command-line values (empty, huge, non-ASCII digits, signs) end in a usage error.
