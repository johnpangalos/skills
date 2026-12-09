# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python (>=3.10) CLI toolkit, `src/click`, pytest.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (covers `src` and `tests/typing`)
  - `.venv/bin/pyright --ignoreexternal --verifytypes click` (tox `typing` env)
  - Docs (tox `docs` env, needs the `docs` dependency group, not in `.venv`):
    `sphinx-build -E -W -b dirhtml docs docs/_build/dirhtml`. Install it outside the repo with
    `UV_PROJECT_ENVIRONMENT=<scratch>/docsenv .venv/bin/uv sync --frozen --no-default-groups
    --group docs`. Offline, the intersphinx fetch warns, so `-W` fails on any tree; build
    without `-W` and check that no other warning appears.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a `@click.command()` driven with `click.testing.CliRunner().invoke(cli, args)`.

## Conventions

- New parameter type: class in `src/click/types.py` with `name`, `convert`, `to_info_dict`
  (plus its `...InfoDict`), `__repr__` and a docstring ending in `.. versionadded::`; export in
  `src/click/__init__.py`; `.. autoclass::` in `docs/api.md` and in the "Built-in Types
  Listing" of `docs/parameter-types.md`; an entry in the `tests/test_info_dict.py` table;
  tests in `tests/test_types/test_<Type>.py`; `assert_type` checks in `tests/typing/`.
- A type with bounds shows them in option help through `Option.get_help_extra` (`range`),
  as `IntRange`/`FloatRange` do.
- A type whose Python value doesn't `str()` back to valid input shows its default in help in
  the syntax it reads (`Enum` shows `.name`, `Duration` shows `1h30m`), in
  `Option.get_help_extra`.
- Changelog: a bullet under the topmost `## Version X.Y.0` / `Unreleased` heading in
  `CHANGES.md` for features (X.Y.Z bugfix sections are for fixes), MyST roles like
  {class}`Name`, ending with {issue}/{pr} refs when known.
- Tests run with warnings as errors (`filterwarnings = error`).

## Standing criteria

- The existing test suite and every Full check still pass.
- A new public feature follows the Conventions above.
- Bad user input fails with a `BadParameter`/`UsageError` (exit code 2, `Error: Invalid
  value for ...`), never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling does that the new code should and doesn't is a finding.
- Every surface a value can come from: command line option and argument, env var, default,
  prompt, `multiple=True`.
- Help output (`--help`) and metavar for the new code read like the sibling's.
- Docs sentences are backed by code and tests; docs examples (`click:example`/`click:run`)
  actually run.
