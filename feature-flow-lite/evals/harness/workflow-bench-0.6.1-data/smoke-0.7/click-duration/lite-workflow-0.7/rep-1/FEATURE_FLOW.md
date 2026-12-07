# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src/click, Python 3.10+).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), `.venv/bin/pytest tests/test_types` (one package)
- Run it: `.venv/bin/python -c 'import click; ...'` building a command and invoking it with `click.testing.CliRunner().invoke(cmd, [...])`, or a script run with `.venv/bin/python script.py --help`

## Conventions

- New built-in parameter type: a `ParamType` subclass in src/click/types.py with a `name` class attribute, a docstring (with a `versionadded` note), `to_info_dict` including its parameters (a `...InfoDict` TypedDict next to it), failures through `self.fail` with a `_()`/`ngettext()` message; exported in src/click/__init__.py as `from .types import X as X`; listed in docs/parameter-types.md "Built-in Types Listing" as an eval-rst `*   .. autoclass:: X` / `:noindex:` block in alphabetical order, and in docs/api.md under Types as `.. autoclass:: X`; tests in tests/test_types/test_X.py plus a case in tests/test_info_dict.py.
- Every user-visible change: a bullet in CHANGES.md under the top `## Version X.Y.Z` / `Unreleased` section, using `{class}`/`{attr}`/`{meth}` roles and ending with `{pr}` and a number.
- Range-bounded types: the bounds error is `{value} is not in the range {range}.` and the range text comes from `_describe_range()` (`x>=MIN`, `x<=MAX`, `MIN<=x<=MAX`); `Option.get_help_extra` in src/click/core.py only shows it for types it names, so a new bounded type must be added there.
- Imports: ruff isort with force-single-line; `import typing as t`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Bad user input reaches the user as a Click usage error (exit code 2, `Error: Invalid value for ...` on stderr), never a traceback, including Python exceptions raised by stdlib constructors (OverflowError, ValueError).
- A rounding or formatting helper used in several branches (min-only, max-only, both bounds) needs a test per branch; trigger: one helper call per branch in `_describe_range`-style code. Probe: swap floor/ceil in one branch and rerun the type's tests; if they still pass, a test is missing.
- A type whose values are written in its own syntax must also accept and describe what callers pass in Python: non-string defaults (e.g. int for a type that takes bare numbers), out-of-domain bounds (e.g. negative), and the `[default: ...]` help text (`str(default)`) should all be in the same syntax; trigger: a new type with a custom string syntax. Probe: `repr(X(min=<negative>))`, `default=<int>`, `show_default=True` with a stdlib-object default.
