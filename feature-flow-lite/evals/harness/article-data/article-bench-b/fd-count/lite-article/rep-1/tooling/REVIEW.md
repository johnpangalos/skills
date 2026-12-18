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

- A new flag appears in `src/cli.rs`, `doc/fd.1`, `contrib/completion/_fd` and CHANGELOG.md, and
  its conflicts are declared in clap (usage error, exit 2), not checked by hand later.
- Output written by the receiver (`src/walk.rs`) handles write errors: a closed or full stdout
  exits non-zero, with a message unless it is a broken pipe.
- Interaction with `--max-results`/`-1`, `--quiet`, `--exec`/`--exec-batch`, `--list-details`,
  `--format` and `--print0`.
- zsh completion exclusions in `contrib/completion/_fd` are declared on both sides of a conflict.
- Exit codes and stderr for every error; tests use `TestEnv` in `tests/tests.rs`.

Report five nits at most.
