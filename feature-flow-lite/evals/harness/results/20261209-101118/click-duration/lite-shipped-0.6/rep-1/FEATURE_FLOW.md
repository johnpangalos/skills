# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library, existing codebase: Python CLI framework (`src/click`), pytest, mypy + pyright, ruff, Sphinx/MyST docs.

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check` (CI also runs pre-commit: codespell, trailing whitespace, end-of-file; and a Sphinx build with `-W`, which isn't installed in `.venv`)
- Targeted: `.venv/bin/pytest tests/test_types/test_<Type>.py`
- Run it: `.venv/bin/python -c 'import click; ...'` with `click.testing.CliRunner`, or a script with `@click.command()` run by `.venv/bin/python script.py --help`

## Conventions

- New parameter type: class in `src/click/types.py`, re-exported in `src/click/__init__.py` (`from .types import X as X`, alphabetical), tests in `tests/test_types/test_<Class>.py`, an info-dict case in `tests/test_info_dict.py`, `autoclass` in `docs/api.md` (types section) and in the "Built-in Types Listing" of `docs/parameter-types.md` (alphabetical), a prose section in `docs/parameter-types.md` when it has options, `.. versionadded::` in the docstring, `CHANGES.md` entry under the newest unreleased version.
- Changelog: bullet under the top `## Version X.Y.Z` / `Unreleased` heading, wrapped at ~80 columns, cross-references with `{class}`, `{pr}`, `{issue}`.
- Module imports at `import click` time must be in `ALLOWED_IMPORTS` in `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- User errors raise `BadParameter`/`UsageError` (via `ParamType.fail`), never a traceback; messages are wrapped in `_()` for gettext like their siblings.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- A new range-like type shows its range in `--help` the way `IntRange` does (`Option.get_help_extra`), and its out-of-range error matches `IntRange`'s wording.
- A type that formats its values for display (bounds, errors) also formats them in `--help` defaults (`show_default=True`), scalar and `multiple=True`/`nargs=2` list defaults alike; `Option.get_help_extra` uses `str()` otherwise.
