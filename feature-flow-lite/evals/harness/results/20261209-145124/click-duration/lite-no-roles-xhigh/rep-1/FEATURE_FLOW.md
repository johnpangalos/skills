# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python (>=3.10) CLI toolkit; src layout, pytest,
flit build, tox in CI.

## Checks

- Full (in `.venv`; CI runs the same through tox and pre-commit):
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict; covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
  - `.venv/bin/pre-commit run --all-files` (codespell, whitespace, end-of-file; needs network
    the first time)
  - Docs: CI runs `sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml` (tox `docs`); sphinx
    is not in `.venv`. Offline, build in a throwaway env without `-W` (intersphinx can't be
    fetched) and check the log for other warnings:
    `.venv/bin/uvx --isolated --from sphinx --with pallets-sphinx-themes --with myst-parser
    --with sphinx-tabs --with sphinxcontrib-log-cabinet --with ./ sphinx-build -E -b dirhtml
    docs <tmpdir>`
  - Plain `.venv/bin/pyright` (no `--verifytypes`) has 5 known errors in `_compat.py`,
    `core.py` and `testing.py`; CI doesn't run it, so only check that no new ones appear.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: write a small `@click.command()` script and run it with `.venv/bin/python`, or use
  `click.testing.CliRunner` in a probe.

## Conventions

- New parameter type: class in `src/click/types.py`; export in `src/click/__init__.py`
  (`from .types import X as X`, case-insensitive sorted); tests in `tests/test_types/test_X.py`;
  `to_info_dict` case in `tests/test_info_dict.py`; `autoclass` in `docs/api.md` (types
  section) and in the "Built-in Types Listing" of `docs/parameter-types.md`; type-narrowing
  checks in `tests/typing/`; `.. versionadded::` in the docstring.
- Changelog: `CHANGES.md`, bullet under the topmost `## Version X.Y.Z` / `Unreleased`, using
  MyST roles ({class}`X`, {meth}`X.y`) and ending with {pr}`NNNN` / {issue}`NNNN` when known.
- Errors from a type go through `self.fail(...)` (raises `BadParameter`), wrapped in `_()` for
  gettext; messages end with a period.

## Standing criteria

- The existing test suite and every check above still pass.
- A new public feature follows the Conventions above.
- No import outside `tests/test_imports.py`'s `ALLOWED_IMPORTS` at `import click` time.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Bad input reaches the user as a usage error (exit code 2, `Error: Invalid value for ...` on
  stderr), never a traceback, through the command line, an env var, a prompt and a default.
- A type that calls `str()`, `int()` or `{value!r}` on a non-string value: an int over 4300
  digits (`default=10**5000`) raises `ValueError` there. `IntRange` and `FLOAT` still crash
  on it.
- Typing: the converted value type is visible to mypy and pyright (`ParamType[T]`), and
  `pyright --verifytypes click` stays at 100%.
