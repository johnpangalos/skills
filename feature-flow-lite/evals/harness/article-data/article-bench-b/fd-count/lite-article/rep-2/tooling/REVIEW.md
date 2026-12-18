# Review

A finding is something that would make this change wrong to merge: behavior that is wrong or
contradicts the request, a regression, a failing check, a convention the repo follows that the
change skips, docs or help text the code doesn't back, or new behavior without a test.

- Give a file and a line as evidence for every finding, and a command and its output when you
  reproduced it.
- When a problem follows a pattern, say where else the pattern occurs, so the fix covers all of it.
- Skip lockfiles, generated files, and anything `scripts/check.sh` already checks.

## What to check here

- A new option appears in `--help`, `doc/fd.1`, `contrib/completion/_fd` and `CHANGELOG.md`.
- Conflicting options are declared with clap so they fail with exit code 2, in either order.
- Output paths handle write errors (`> /dev/full`) with a `[fd error]` message and non-zero exit;
  a broken pipe exits quietly.
- Ctrl-C (`interrupt_flag` in `src/walk.rs`) and `--max-results` early exit still behave.
- Exit codes and stderr for every error.

Report five nits at most.
- Tests that use Linux-only paths (`/dev/full`) are gated `#[cfg(target_os = "linux")]`, not
  `#[cfg(unix)]`, because CI also runs macOS.
