# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI toolkit (src/click, Python >= 3.10).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check` (pyproject sets `fix = true`, so this also applies fixes)
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file) or `.venv/bin/pytest tests/test_types` (one package)
- Run it: `.venv/bin/python -c 'import click; ...'` or a script with a `@click.command()`, invoked via `click.testing.CliRunner().invoke(cmd, [...])` or `.venv/bin/python script.py --help`

## Conventions

- New parameter type: class in src/click/types.py (subclass `ParamType[<value type>]`, class-level `name`, `convert` returns early on an already-converted value, errors via `self.fail(msg, param, ctx)`, `to_info_dict` override with a `<Name>InfoDict` TypedDict when it has fields, `.. versionadded::` in the docstring); export in src/click/__init__.py as `from .types import X as X` in alphabetical order; tests in tests/test_types/test_<ClassName>.py (parametrized success and failure cases) plus a case in tests/test_info_dict.py; docs in docs/parameter-types.md ("Built-in Types Listing" autoclass blocks, alphabetical, with `:noindex:`) and docs/api.md autoclass block; CHANGES.md bullet under the top "Unreleased" version with {class} roles and a {pr} reference.
- Typing: public types are generic; tests/typing/*.py files are checked by mypy and pyright (`assert_type`).
- A bounded parameter type shows its range in `--help` only via the `isinstance(self.type, (...))` tuple in `Option.get_help_extra` (src/click/core.py); add the type there and give it a `_describe_range()` that returns "" when unbounded.
- CHANGES.md `{pr}` needs the real PR number; a run cannot know it, so a `{pr}`NNNN`` placeholder must be filled in when the PR is opened.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Bad user input reaches the user as a Click usage error (exit code 2, "Error: Invalid value for ..."), never a traceback; probe via `CliRunner` and check `result.exception` is a `SystemExit`.
- Trigger: new code calls `int()` on user-supplied digit strings. `int()` raises `ValueError` (not `OverflowError`) past `sys.int_info.str_digits_check_threshold` (4300 digits), and accepts `1_000` and non-ASCII digits; probe `"1" * 5000`, `"1_000"`, `"٥"` through `convert` and check each is a `BadParameter`.
