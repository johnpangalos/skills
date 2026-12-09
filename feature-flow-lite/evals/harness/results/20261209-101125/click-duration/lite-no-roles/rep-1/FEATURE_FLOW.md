# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Library (Python CLI framework), existing codebase; Python 3.10+, typed (mypy strict, pyright).

## Checks

- Full: `.venv/bin/pytest`; `.venv/bin/ruff check`; `.venv/bin/ruff format --check`;
  `.venv/bin/mypy` (covers `src` and `tests/typing`). CI also runs pyright
  `--verifytypes click`, codespell and `sphinx-build -W` (docs) via tox when available.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: `.venv/bin/python -c "import click; ..."` or `click.testing.CliRunner` in a probe.

## Conventions

- New parameter type: class in `src/click/types.py`, export in `src/click/__init__.py`,
  `autoclass` in `docs/api.md` (Types) and in the "Built-in Types Listing" of
  `docs/parameter-types.md`, a `to_info_dict` case in `tests/test_info_dict.py`, tests in
  `tests/test_types/test_<ClassName>.py`, typing checks in `tests/typing/typing_<name>.py`.
- Changelog: bullet under the topmost "Unreleased" version in `CHANGES.md`, Sphinx-MyST roles
  (`{class}`, `{pr}`, `{issue}`).
- Errors from a type go through `self.fail(...)` so they become a `BadParameter` usage error
  (exit code 2); messages wrapped in `gettext` `_()`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- pytest runs with `filterwarnings = error`: new code emits no warnings.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog);
  anything the sibling does that the new code should and doesn't is a finding.
- Invalid input through the real CLI (`CliRunner`) exits 2 with a usage message, never a
  traceback.
- Overflow on huge inputs.
- With `show_default=True`, the default in `--help` is a value the type accepts back
  (`Option.get_help_extra` uses `str()` unless the type is special-cased there).
