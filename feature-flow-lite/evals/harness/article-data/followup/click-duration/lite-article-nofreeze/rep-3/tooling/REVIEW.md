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

- The change follows the patterns around it: naming, `__init__.py` exports, `docs/api.md` and
  `docs/parameter-types.md`, a `CHANGES.md` entry under the unreleased version with `{pr}`/`{issue}`.
- Anything the closest sibling does (e.g. `IntRange` for a range type: `to_info_dict`, help range
  in `Option.get_help_extra`, `__repr__`, error wording) that the new code should and doesn't.
- Every bad user value raises `BadParameter` (a usage error, exit code 2), never a traceback,
  including overflow and `int()` digit limits.
- Public API is fully typed (`pyright --verifytypes click` stays at 100%) and has a
  `versionadded` note.

- Error branches chosen by a prefix or shape of the input (e.g. a leading `-` meaning
  "negative") have tests that assert the exact message, not a shared prefix of two messages.

Report five nits at most.
