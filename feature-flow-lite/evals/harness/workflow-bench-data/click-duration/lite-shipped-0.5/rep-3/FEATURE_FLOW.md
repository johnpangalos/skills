# Feature Flow: Click

## Kind

Existing codebase of a library: Click, Python CLI framework (src layout, `src/click/`).

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - `.venv/bin/pyright` (tox `typing` env runs it too; as of 8.6.0 dev it has 5 errors
    already on a clean tree in `_compat.py`, `core.py`, `decorators.py`, `testing.py`, so
    only new errors count)
- Targeted: `.venv/bin/pytest tests/test_types/test_<Type>.py`
- Run it: write a small script with `@click.command()` and run it with `.venv/bin/python script.py --opt value`, or use `click.testing.CliRunner`.

## Conventions

- New parameter type: class in `src/click/types.py`; export in `src/click/__init__.py`
  (`from .types import X as X`); tests in `tests/test_types/test_<X>.py`; an entry in
  `tests/test_info_dict.py`; `autoclass` in `docs/api.md` (Types section) and in the
  "Built-in Types Listing" of `docs/parameter-types.md`; a `CHANGES.md` entry under the
  unreleased version, ending with `{pr}` or `{issue}` refs when known.
- Range types show their range in option help via `core.py` (`_NumberRangeBase` check
  near `Option.get_help_extra`); a new bounded type must do the same.

## Standing criteria

- The existing test suite still passes, and every Full check passes.
- A new public feature follows the Conventions above.
- Errors from user input are `click.BadParameter`/usage errors (exit 2), never tracebacks.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog);
  anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Run the new type through a real command with `CliRunner`: valid value, invalid value
  (exit code 2, message on output, no traceback), `--help` output, `to_info_dict()`.
- A bounded type must reject bounds it can't display correctly (negative or sub-unit) in
  `__init__`; check `repr` and `--help` for every bound you accept.
