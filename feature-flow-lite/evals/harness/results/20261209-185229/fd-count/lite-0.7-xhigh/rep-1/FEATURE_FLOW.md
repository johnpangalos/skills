# Feature Flow: fd

## Kind

Existing codebase of a CLI: Rust (edition 2024), clap derive for argument parsing, `ignore`
crate for the parallel walk.

## Checks

- Full (as CI runs them, `.github/workflows/CICD.yml`):
  - `cargo fmt -- --check`
  - `cargo clippy --all-targets --all-features -- -Dwarnings`
  - `cargo test --locked --all-features`
- Targeted: `cargo test --test tests <name_substring>` (integration), `cargo test --bin fd`
  (unit tests inside `src/`).
- Run it: `cargo run -- [OPTIONS] [pattern] [path...]`, or `target/debug/fd` after a build.

## Conventions

- New flag: `src/cli.rs` (field on `Opts`, clap conflicts declared there; usage errors exit 2),
  `src/config.rs` + `construct_config` in `src/main.rs` if the walker needs it, behaviour in
  `src/walk.rs` (`ReceiverBuffer` for output, `spawn_senders` for filters), man page entry in
  `doc/fd.1`, hand-written zsh completion `contrib/completion/_fd` (bash/fish/powershell are
  generated from clap), `CHANGELOG.md` under `# Upcoming Release` → `## Features`, integration
  tests in `tests/tests.rs` using `TestEnv` (`DEFAULT_DIRS`/`DEFAULT_FILES`).
- `README.md` embeds `fd -h` output; update it only if the flag shows in short help
  (`hide_short_help = false`).
- Tests that need exact bytes (trailing newline, NUL) use `assert_success_and_get_output` /
  `assert_output_raw`; `assert_output` normalizes and sorts lines.
- `TestEnv::new` always adds a `symlink` → `one/two` entry (broken in an empty env), which
  counts as a result; `assert_error` matches whole stderr lines as a prefix, so check a
  substring by running `std::process::Command::new(te.test_exe())` directly.
- `doc/fd.1` is raw roff: no text line may start with `'` or `.` (control characters). Check by
  eye if `groff`/`man` aren't installed.

## Standing criteria

- The existing test suite still passes; a new flag follows the Conventions above.
- Every error exits non-zero with a message on stderr; conflicting flags are clap usage errors
  (exit 2).
- Write errors on stdout (`> /dev/full`) exit non-zero.

## Reviewer checklist

- The change follows the patterns around it (naming, `long_help` wording, registration in man
  page, zsh completion and changelog); anything the sibling flag does that the new one should
  and doesn't is a finding.
- Exit codes and stderr for every error, including stdout write failures.
- Interaction with `--max-results`/`-1`, `--quiet`, the exec family (`-x`, `-X`, `-l`),
  `--format`, `--print0`, multiple search paths, and Ctrl-C (the ctrlc handler is only
  installed when colors are on).
