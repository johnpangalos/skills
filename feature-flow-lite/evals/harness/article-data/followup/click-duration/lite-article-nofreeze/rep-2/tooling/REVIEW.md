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

- The change follows the patterns around it: a new public name is exported from
  `src/click/__init__.py`, listed in `docs/api.md`, has a `versionadded`/`versionchanged`
  directive, and a `CHANGES.md` entry under the top (unreleased) version.
- A new parameter type behaves like its closest sibling: `convert` accepts values already of the
  target type, works with `param` and `ctx` set to `None` (prompts), reports every bad input
  through `self.fail` (a `BadParameter`, never a traceback), and has a `to_info_dict` entry in
  `tests/test_info_dict.py`.
- Everything the user types reaches a usage error, including huge numbers (`OverflowError`,
  Python's int digit limit) and non-ASCII digits.
- New runtime imports in `click` are on the allowlist in `tests/test_imports.py`.
- Wording of error and help text matches the existing messages in `src/click/types.py`.

Report five nits at most.
