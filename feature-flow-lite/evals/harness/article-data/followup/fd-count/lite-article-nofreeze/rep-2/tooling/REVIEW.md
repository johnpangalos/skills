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

- A new option follows its siblings: clap attribute and help text in `src/cli.rs`, field in
  `src/config.rs`, the man page `doc/fd.1`, the hand-written zsh completion
  `contrib/completion/_fd`, a CHANGELOG line under "Upcoming Release", tests in `tests/tests.rs`.
- Conflicting options are rejected by clap (`conflicts_with`) in both argument orders. Remember that
  `-x`/`-X` swallow the rest of the line until `;`.
- Output paths: write errors (`> /dev/full`) exit non-zero with `[fd error]` on stderr; a broken
  pipe stays silent; Ctrl-C exits 130.
- Anything that changes what's printed behaves the same with several search paths, `--max-results`,
  `-1`, `--threads=1` and the buffered (sorted) and streaming modes in `src/walk.rs`.
- Exit codes: 0 success, 1 general error / no results with `--quiet`, 2 usage error (clap).

Report five nits at most.
