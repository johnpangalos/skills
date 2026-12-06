# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python (3.10+) command-line interface toolkit.
Source in `src/click/`, tests in `tests/`, Sphinx/MyST docs in `docs/`.

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one test file; add `-k name` for one test)
- Run it: `.venv/bin/python -c 'import click; ...'`, or a small script defining a `@click.command()` run with `.venv/bin/python script.py --help` / args; in tests use `click.testing.CliRunner`.

## Conventions

- New parameter type: class in `src/click/types.py` (subclass `ParamType[<value type>]`, set
  `name`, implement `convert`, `__repr__`, `to_info_dict` when it has options, errors via
  `self.fail(...)` with `_()`/`ngettext` messages); export in `src/click/__init__.py` as
  `from .types import X as X` (alphabetical); tests in `tests/test_types/test_<ClassName>.py`;
  an entry in `tests/test_info_dict.py`; a typing test in `tests/typing/typing_<name>.py` using
  `assert_type`; docs: `.. autoclass::` in `docs/api.md` (Types section) and in the "Built-in
  Types Listing" of `docs/parameter-types.md`, plus a prose section there if it has options;
  docstring with `.. versionadded:: <unreleased version>`.
- Changelog: a bullet under the topmost `## Version X.Y.Z` / `Unreleased` heading in
  `CHANGES.md` (features go in the next minor version, fixes in the patch version), using MyST
  roles like {class}`Name` and ending with {pr}`NNNN` or {issue}`NNNN` when known.
- pytest runs with `filterwarnings = error`: any warning a change triggers fails the suite.
- A bounded type that should show `[range]` in `--help` must be added to the isinstance check in `Option.get_help_extra` (`src/click/core.py`), which otherwise only covers `_NumberRangeBase`.

## Standing criteria

- The existing test suite still passes, along with mypy (strict), pyright verifytypes, ruff
  check and ruff format.
- A new public feature follows the Conventions above.
- Invalid user input reaches the user as a Click usage error (exit code 2, `Error: Invalid
  value for ...` on stderr), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- Run every user-facing error through `CliRunner` and check exit code 2 and the message: an
  uncaught `ValueError`/`OverflowError`/`TypeError` is a finding.
- `--help` output, `to_info_dict()` and `repr()` for a new type look like the sibling's.
- Trigger: a type displays its bounds coarser than they compare (e.g. timedelta bounds shown to the millisecond). Probe a value just below a sub-unit bound: a message like `1ms is not in the range x>=1ms.` or help showing a bound the type rejects is a finding, and a test that only checks the accepted side is too weak.
- Every error a new type raises quotes the offending value, as IntRange and DateTime do; a fixed message such as `Durations cannot be negative.` is a finding.
