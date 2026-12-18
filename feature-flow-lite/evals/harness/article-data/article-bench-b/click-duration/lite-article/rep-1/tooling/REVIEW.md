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

- The change follows the patterns around it: naming, `__init__.py` re-export, `docs/api.md`,
  `docs/parameter-types.md`, `CHANGES.md` under the unreleased version, `versionadded`.
- Anything the closest existing sibling (e.g. `IntRange` for a parameter type) does that the new
  code should and doesn't: `to_info_dict`, `__repr__`, error wording via `self.fail`, handling of
  already-converted values passed as defaults.
- Every way a user value can make the code raise something other than `BadParameter`
  (overflow, Unicode digits, huge strings) is a bug. Python's `int()` refuses strings over 4300
  digits, even when they are only leading zeros.

Report five nits at most.
