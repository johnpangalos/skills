# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (src layout, `src/click`).

## Checks

- Full:
  - `.venv/bin/pytest` (pytest runs with `filterwarnings = error`, so any stray warning fails)
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy` (strict, over `src` and `tests/typing`)
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: write a small script with `@click.command()` and run it with `.venv/bin/python`, or use
  `click.testing.CliRunner` in a probe.

## Conventions

- Any user-visible change: an entry under the top unreleased version in `CHANGES.md`, citing
  `{pr}`/`{issue}` and `{class}`/`{meth}` roles.
- Deprecation: `DeprecationWarning` whose message says what replaces it and that it goes in
  Click 9.0; a bullet in `docs/upgrade-guides.md` under "Deprecations"; tests in
  `tests/test_deprecations.py` or next to the feature, using `pytest.warns`/`pytest.deprecated_call`.
- Parameter features: code in `src/click/core.py` (`Parameter`, `Option`, `Argument`), tests in
  `tests/test_options.py` / `tests/test_arguments.py`, docs in `docs/parameters.md` or
  `docs/options.md` / `docs/arguments.md`.
- New public method/property: a `.. versionadded::` / `.. versionchanged::` line in its docstring.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Nothing Click calls internally emits a warning the user didn't cause (pytest turns warnings
  into errors).

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version notes, docs,
  changelog); anything the sibling does that the new code should and doesn't is a finding.
- Subclass hooks: a user subclass of `Option`/`Argument` that overrides the old or new hook
  still behaves as documented. A check on a deprecated hook covers an override that comes from a
  mixin, not only one in `cls.__dict__`.
