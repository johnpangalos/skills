# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, Python 3.10+).

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy`; `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI's `typing`
  tox env runs both mypy and pyright)
- Docs (when `docs/` changes): `uv run --locked --no-default-groups --group docs sphinx-build
  -E -W -b dirhtml docs <out-dir>`; offline, the intersphinx fetch warning is expected and
  is the only warning base has.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a `click.command()` driven with `click.testing.CliRunner`, or a script run with
  `.venv/bin/python`

## Conventions

- New parameter type: class in `src/click/types.py`, re-exported in `src/click/__init__.py`
  (`from .types import X as X`), tests in `tests/test_types/test_<Name>.py`, an entry in
  `tests/test_info_dict.py`, typing checks in `tests/typing/`, `.. autoclass::` in both
  `docs/api.md` and the "Built-in Types Listing" of `docs/parameter-types.md`.
- Every user-visible change: an entry under the topmost "Unreleased" version in `CHANGES.md`,
  using `{class}`/`{meth}` roles and `{issue}`/`{pr}` references when a number exists.
- New public API gets a `.. versionadded::` in its docstring, with the three-part version
  (`8.6.0`, not `8.6`).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Bad user input raises `BadParameter` (via `ParamType.fail`) and the CLI exits 2 with a usage
  error, never a traceback.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling type does that the new code should and doesn't is a finding.
- `to_info_dict`, `__repr__`, metavar in `--help`, and values that are already converted
  (defaults) behave like the sibling's.
- Every error path for user input, including overflow and non-ASCII digits, gives a usage error.
