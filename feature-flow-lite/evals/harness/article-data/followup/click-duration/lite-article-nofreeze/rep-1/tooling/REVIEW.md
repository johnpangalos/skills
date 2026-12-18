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

- The change follows the patterns around it: registration in `click/__init__.py`, docs in
  `docs/api.md` and `docs/parameter-types.md`, a `CHANGES.md` entry under the unreleased version.
- Anything the closest existing sibling does (e.g. `IntRange` for a bounded type: help range,
  `to_info_dict`, error wording) that the new code should and doesn't.
- Bad user input gives a usage error (exit 2), including overflow and huge inputs, not a traceback.
- Defaults pass through `convert`, so a type must accept its own already-converted value.
- Public API stays fully typed (pyright `--verifytypes` score 100%).

Report five nits at most.
