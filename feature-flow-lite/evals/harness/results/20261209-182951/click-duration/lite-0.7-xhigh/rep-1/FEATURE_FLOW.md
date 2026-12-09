# Feature Flow: Click

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a library: Click, a Python CLI toolkit (`src/click`, Python >= 3.10).

## Checks

- Full: `.venv/bin/pytest`
- Full: `.venv/bin/mypy`
- Full: `.venv/bin/pyright --ignoreexternal --verifytypes click` (CI `tox -e typing`)
- Full: `.venv/bin/ruff check`
- Full: `.venv/bin/ruff format --check`
- Not runnable offline here: codespell (pre-commit) and the Sphinx docs build (`tox -e docs`);
  run any `click:example` code from a changed docs page by hand instead.
- Targeted: `.venv/bin/pytest tests/test_types/test_IntRange.py`
- Run it: a `CliRunner().invoke(cmd, args)` script, or `.venv/bin/python script.py --help`.

## Conventions

- New parameter type: class in `src/click/types.py` (docstring with `.. versionadded::`),
  re-export in `src/click/__init__.py`, tests in `tests/test_types/test_<Name>.py`, a case in
  `tests/test_info_dict.py`, typing check in `tests/typing/`, `docs/api.md` autoclass,
  `docs/parameter-types.md` (example section and the Built-in Types Listing), `CHANGES.md`.
- Range-like types: `Option.get_help_extra` in `src/click/core.py` shows the range in help.
- Changelog: one bullet under the top `## Version X.Y.Z` / `Unreleased` in `CHANGES.md`,
  MyST roles (`{class}`, `{meth}`), ending with `{pr}` or `{issue}` when the number is known.
- Error messages go through `gettext` (`_()` / `ngettext`) and `ParamType.fail`.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Bad user input gives a `BadParameter`/`UsageError` (exit code 2, message on stderr),
  never a traceback.
- `click` imports only the stdlib modules allowed in `tests/test_imports.py`.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog);
  anything the sibling does that the new code should and doesn't is a finding.
- Every user-facing failure path goes through the CLI (`CliRunner`) as exit code 2 with
  `Error:` on output, including values from defaults, prompts and environment variables.
- Docs examples actually run and print what the page says.
- A type's `convert` gets Python values (defaults) as well as strings: probe both. An int of
  more than 4300 digits makes `repr()`/`str()` raise in every Click type; not a finding alone.
