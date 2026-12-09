# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI framework (`src/click`), Python 3.10+.

## Checks

- Full:
  - `.venv/bin/pytest`
  - `.venv/bin/ruff check`
  - `.venv/bin/ruff format --check`
  - `.venv/bin/mypy`
  - CI also runs (tox): `pyright --ignoreexternal --verifytypes click`, `pre-commit run
    --all-files` (codespell, trailing whitespace) and `sphinx-build -W` on `docs/`.
- Targeted: `.venv/bin/pytest tests/test_options.py -k name`
- Run it: a `@click.command()` driven through `click.testing.CliRunner().invoke(cli, args)`.

## Conventions

- Public API change or new behavior: entry under the topmost unreleased `## Version` in
  `CHANGES.md`, with `{pr}`/`{issue}` roles and `{meth}`/`{class}` cross-references;
  `.. versionadded::`/`.. versionchanged::` in the docstring with the version number.
- Deprecation: a bullet under "Deprecations" in `docs/upgrade-guides.md` saying what to migrate
  to; warnings use `DeprecationWarning` with `stacklevel=_outside_click_stacklevel()` so they
  point at user code; tests in `tests/test_deprecations.py`.
- Parameter behavior: tests in `tests/test_options.py` / `tests/test_arguments.py`, docs in
  `docs/parameters.md` (and `docs/options.md` / `docs/arguments.md` for kind-specific detail).
- pytest runs with `filterwarnings = error`: any warning Click emits on import or in a test
  that doesn't expect it fails the suite.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- Click never triggers its own deprecation warnings.

## Reviewer checklist

- The change follows the patterns around it (naming, docstrings with version notes, changelog,
  docs); anything the sibling does that the new code should and doesn't is a finding.
- Warnings point at the user's line (check `warning.filename`), not at Click or the stdlib.
- Third-party subclasses of `Parameter`, `Option` and `Argument` keep working.
- Deprecating an overridable member: the subclass check also catches an override that arrives
  through a mixin (`class X(Mixin, click.Option)`), and a warning raised from
  `__init_subclass__` skips the `abc` frame of `ABCMeta.__new__`.
