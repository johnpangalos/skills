# Review

<!-- Read by code review tools and by feature-flow's review. Keep the last line. -->

A finding is something that would make this change wrong to merge: behavior that is wrong or
contradicts the request, a regression, a failing check, a convention the repo follows that the
change skips, docs or help text the code doesn't back, or new behavior without a test.

- Give a file and a line as evidence for every finding, and a command and its output when you
  reproduced it.
- When a problem follows a pattern, say where else the pattern occurs, so the fix covers all of it.
- Skip lockfiles, generated files, and anything `scripts/check.sh` already checks.

## What to check here

- The change follows the patterns around it: naming, re-export in `click/__init__.py`, docs in
  `docs/api.md` and `docs/parameter-types.md`, a `CHANGES.md` entry under the unreleased version.
- Anything the closest existing sibling (e.g. `IntRange` for a new type) does that the new code
  should and doesn't: info dict, repr, help text, error wording, `versionadded`.
- Bad user input raises `BadParameter` through `self.fail`, never `ValueError`, `TypeError` or
  `OverflowError` escaping as a traceback.
- Parsers that use `\d`, `int()` or `str.isdigit()` also accept non-ASCII digits and `_`; check
  that is intended.
- A type with its own value syntax shows defaults in that syntax everywhere: `--help` (single and
  `multiple`/`nargs` defaults), prompts, and error messages, not `str()` of the Python object.
- New public API is typed (mypy strict, `pyright --verifytypes`) and has a `tests/typing` file.

Report five nits at most.
