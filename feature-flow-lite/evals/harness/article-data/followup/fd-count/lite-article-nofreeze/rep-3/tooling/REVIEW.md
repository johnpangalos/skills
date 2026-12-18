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

- A new option appears in `src/cli.rs` (help + long help), `doc/fd.1`, `contrib/completion/_fd`
  (with its conflict groups), and `CHANGELOG.md` under "Upcoming Release".
- Conflicting options are declared in clap (`conflicts_with*`), so they're usage errors (exit 2),
  not runtime checks.
- Output written to stdout reports write errors (`> /dev/full`) with a message and a non-zero
  exit; a broken pipe exits quietly.
- Exit codes: 0 success, 1 general error / no results with `--quiet`, 2 usage error, 130 SIGINT.
- Integration tests live in `tests/tests.rs` using `TestEnv`; no test spawns a process per
  generated input.

Report five nits at most.
