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

- A new flag appears in `src/cli.rs`, `doc/fd.1`, `contrib/completion/_fd` and `CHANGELOG.md`
  (Upcoming Release), and has tests in `tests/tests.rs`.
- Flag conflicts are declared in clap (usage error, exit 2), in both argument orders, and mirrored
  in the zsh completion's exclusion lists.
- Output paths: `--exec`/`--exec-batch` bypass `ReceiverBuffer` in `src/walk.rs`; anything that
  changes printing must handle both, plus `--max-results`, `--quiet`, Ctrl-C and write errors.
- Exit codes and stderr for every error; write failures (`/dev/full`) are not silent.
- Unix-only behavior (symlinks, newlines in filenames) is gated with `#[cfg(unix)]` in tests.

Report five nits at most.
