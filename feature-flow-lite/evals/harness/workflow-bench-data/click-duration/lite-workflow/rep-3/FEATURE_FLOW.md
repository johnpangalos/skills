# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, the Python CLI toolkit (src/click, Python 3.10+, flit).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Full: `.venv/bin/ruff check --no-fix`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), `.venv/bin/pytest tests/test_types` (one package)
- Run it: `.venv/bin/python -I -c 'import click; ...'` or a small script with an `@click.command()` driven through `click.testing.CliRunner().invoke(cmd, [...])`; `.venv/bin/python -m <module>` for a scratch command file outside the repo

## Conventions

- New parameter type: class in `src/click/types.py` with a `to_info_dict` and its own `XxxInfoDict` if it has options, a `__repr__`, errors through `self.fail(_("..."))`; exported in `src/click/__init__.py` as `from .types import X as X` (alphabetical); `.. autoclass::` in `docs/api.md` (types section) and in the "Built-in Types Listing" of `docs/parameter-types.md`, plus a short section with a `click:example` if it has options; tests in `tests/test_types/test_<ClassName>.py`, an info-dict case in `tests/test_info_dict.py`; `CHANGES.md` entry under the topmost `Unreleased` version.
- Changelog: one bullet per change under the topmost `## Version X.Y.Z` / `Unreleased` heading in `CHANGES.md` (features go in the next minor, not a pending bugfix release), using MyST roles like {class}`Name`.
- A bounded parameter type that does not subclass `_NumberRangeBase` must be added to the `isinstance` check in `Option.get_help_extra` (src/click/core.py) or its range never shows in `--help`; a typed sample in `tests/typing/` uses `typing_extensions.assert_type` and is checked by mypy.
- `import click` may only import the stdlib modules listed in `tests/test_imports.py` ALLOWED_IMPORTS; a new top-level import in `src/click` must be on that list.

## Standing criteria

- The existing test suite still passes, and every Full check above passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Errors from a parameter type surface as a Click usage error (exit code 2, `Error: Invalid value for ...` on stderr) through `CliRunner`, never a traceback.
- A parameter type that accepts `int` via `isinstance(value, int)` must reject `bool` first, or `default=True` silently converts to 1.
- A conversion error (including an out-of-range one) quotes the value as the user typed it, not a normalised re-spelling (`5400000ms` must not be echoed as `1h30m`).
