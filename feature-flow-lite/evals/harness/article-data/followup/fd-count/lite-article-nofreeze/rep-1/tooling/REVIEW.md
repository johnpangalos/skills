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

- A new option appears everywhere its siblings do: `src/cli.rs` (help and long help),
  `doc/fd.1`, the hand-written zsh completion `contrib/completion/_fd`, and `CHANGELOG.md`
  under "Upcoming Release".
- Conflicting options are rejected by clap (`conflicts_with`), so the error is a usage error
  (exit code 2), not a runtime one.
- Output goes through `ReceiverBuffer` in `src/walk.rs`; a write error on stdout exits non-zero
  with "Could not write to output" on stderr, and a broken pipe exits quietly.
- Output modes must hold in both receiver modes: buffering (sorted, < 100 ms) and streaming
  (forced with the hidden `--max-buffer-time=0`).
- An output mode that prints once at the end (a summary, a count) checks `interrupt_flag` first,
  so Ctrl-C never prints a partial result that looks final.
- Overflow on large inputs; exit codes and stderr for every error.
- Integration tests in `tests/tests.rs` use `TestEnv`; `assert_output` sorts lines and trims
  whitespace, so exact-byte checks need `assert_success_and_get_output`.

Report five nits at most.
