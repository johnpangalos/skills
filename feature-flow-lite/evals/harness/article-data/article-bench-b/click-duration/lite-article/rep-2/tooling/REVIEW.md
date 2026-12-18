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

- The change follows the patterns around it: export in `click/__init__.py`, docs in `docs/api.md`
  and `docs/parameter-types.md`, `CHANGES.md` entry under the unreleased version, `versionadded`.
- Anything the closest sibling does that the new code should and doesn't (for a parameter type:
  `IntRange`/`DateTime` — accepting already-converted values, `to_info_dict`, `__repr__`, metavar,
  range shown in `--help`, error wording via `self.fail`).
- `convert` must never let `ValueError`/`OverflowError`/`TypeError` escape as a traceback for user
  input; it must also run with `param` and `ctx` set to `None` (prompts).
- A new type whose values `str()` differently from the syntax it accepts: check `show_default`
  and range text in `--help` print the accepted syntax.
- Messages go through `_()`/`ngettext` for translation.

Report five nits at most.
