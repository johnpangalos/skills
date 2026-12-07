# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: Click, a Python CLI framework (src/click, pytest, mypy strict, ruff)

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click`
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py` (one file), or `.venv/bin/pytest tests/test_types` (one package)
- Run it: `.venv/bin/python -c "import click; ..."` with a small `@click.command()`, or `click.testing.CliRunner().invoke(cmd, args)` in a probe script

Notes: CI runs these through tox (`[tool.tox]` in pyproject.toml: pytest, `style` = pre-commit
ruff/codespell, `typing` = mypy + pyright, `docs` = sphinx -W). Sphinx and codespell are not in
`.venv`. `ruff check` has `fix = true` in pyproject, so it rewrites files; add `--no-fix` to
only report.

## Conventions

- New parameter type: class in `src/click/types.py` next to its sibling (docstring with
  `.. versionadded::` for the unreleased version), re-export in `src/click/__init__.py`
  (`from .types import X as X`, alphabetical), `.. autoclass::` in `docs/api.md` and in the
  "Built-in Types Listing" of `docs/parameter-types.md` (alphabetical), an entry in
  `tests/test_info_dict.py`, a test file `tests/test_types/test_<Name>.py`, and a typing check
  in `tests/typing/` (e.g. `typing_prompt.py`).
- Changelog: `CHANGES.md`, a bullet under the topmost `## Version X.Y.Z` / `Unreleased`
  section, ending with `{pr}` or `{issue}` refs; Sphinx roles such as {class}`Name`.
- Tests live under `tests/`; pytest runs with `filterwarnings = error`.
- A new range-capable non-numeric type gets its range into `--help` by joining the `isinstance` tuple in `Option.get_help_extra` (core.py ~3684); the `count` guard there reads `type.min`/`type.max`, so the type needs both attributes.
- `import click` may only import the stdlib modules in `ALLOWED_IMPORTS` in
  `tests/test_imports.py`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Every user error surfaces as a Click usage error (`BadParameter` via `ParamType.fail`, exit
  code 2, `Error: Invalid value for ...`), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration in `click/__init__.py`,
  docs in `docs/api.md` and `docs/parameter-types.md`, `CHANGES.md` entry, info dict).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Errors from values on the command line, env vars, defaults and prompts all reach the user as
  a usage error with exit code 2, not a traceback (check `OverflowError`, huge numbers, odd
  types).
- Trigger: a failure message that formats an already-converted value (a `default=` or passthrough object). Use `str()`, not `{value!r}`. Probe: `Duration().convert(timedelta(seconds=-1), None, None)` printed `datetime.timedelta(days=-1, seconds=86399)`.
- Trigger: a non-str type whose default can be a Python object. With `show_default=True`, help prints `str(default)`. Check that the type's `convert` accepts that text. Probe: `default=timedelta(minutes=5)` showed `[default: 0:05:00]`, which `Duration` rejects.
- Trigger: a regex grammar with unit suffixes that share a prefix (`m`/`ms`). Probe `5ms`, `1m5ms`, `500ms1m`, and time a 100k-digit string plus a bad suffix to catch backtracking.
