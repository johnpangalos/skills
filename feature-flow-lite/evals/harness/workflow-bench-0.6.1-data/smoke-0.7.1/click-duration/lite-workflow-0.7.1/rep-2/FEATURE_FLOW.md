# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, Python 3.10+ CLI toolkit (src layout, `src/click`).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/ruff check --no-fix`
- Full: `.venv/bin/ruff format --check`
- Targeted: `.venv/bin/pytest tests/test_types/test_<Name>.py` (or `.venv/bin/pytest tests/<file>.py -k <expr>`)
- Run it: `.venv/bin/python -c 'import click; ...'` building a command and calling it with `click.testing.CliRunner().invoke(cmd, [...])`, or `.venv/bin/python script.py --help`

Note: pyproject sets ruff `fix = true`, so plain `ruff check` silently rewrites files; use
`--no-fix` when checking. CI also runs pre-commit (codespell, trailing whitespace) and pyright
via tox.
- Typing (CI `tox -e typing`): `.venv/bin/pyright --ignoreexternal --verifytypes click` must stay at 100% completeness.

## Conventions

- New parameter type: class in `src/click/types.py` (subclass `ParamType[T]`, `name`,
  `to_info_dict` with its own `...InfoDict`, `convert` failing through `self.fail(msg, param,
  ctx)`, `__repr__`); re-export in `src/click/__init__.py` as `from .types import X as X` in
  alphabetical order; tests in `tests/test_types/test_<Name>.py` plus a parametrized case in
  `tests/test_info_dict.py`; autoclass entry in `docs/parameter-types.md` "Built-in Types
  Listing" and in `docs/api.md` types section; changelog bullet in `CHANGES.md`.
- Changelog: bullet under the top `## Version X.Y.Z` section whose next line is `Unreleased`,
  using MyST roles ({class}`Name`, {pr}`NNNN` / {issue}`NNNN`).
- User-visible strings are wrapped in `_()` / `ngettext()` from gettext.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the sibling named in FILES does that the new code should and doesn't is a finding.
- A parameter-type error reaches the user as a Click usage error (exit code 2, `Error: Invalid
  value for ...` on stderr), never a traceback; probe it through `CliRunner` with
  `standalone_mode` on, not only by calling `convert`.
- A bounded type (min/max) must show its range in `--help` like IntRange's `[x>=1]`; Option.get_help_extra (src/click/core.py ~:3684) only does this for `_NumberRangeBase`, so a new range-like type needs that hook widened. Probe: `--help` on an option with `type=X(min=...)`.
