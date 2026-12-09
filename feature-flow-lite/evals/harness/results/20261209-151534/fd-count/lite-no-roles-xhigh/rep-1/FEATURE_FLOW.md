# Feature Flow: fd

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a CLI: Rust (edition 2024, MSRV 1.90), clap derive for arguments,
integration tests that run the built binary.

## Checks

- Full (what CI runs, in order):
  - `cargo fmt -- --check`
  - `cargo clippy --all-targets --all-features -- -Dwarnings`
  - `cargo test --locked --all-features`
- Targeted: `cargo test --test tests <name_substring>`
- Run it: `cargo build && target/debug/fd <args>`; probe trees go in the scratchpad, not the repo.

## Conventions

- New flag: field with clap attributes and a `///` long help on `Opts` in `src/cli.rs` (placed
  next to its closest sibling; output-only options use `hide_short_help = true`); conflicts as
  `conflicts_with_all([...])` on the new arg, by arg id (`exec`, `exec_batch`, `list_details`,
  `format`, `null_separator`, `quiet`, ...); a `Config` field in `src/config.rs` set in
  `construct_config` in `src/main.rs`; behaviour in `src/walk.rs` (search) or `src/output.rs`
  (printing); a `.TP` entry in `doc/fd.1`; the hand-written zsh completion
  `contrib/completion/_fd` when its siblings appear there (bash/fish/powershell are generated
  by clap via `--gen-completions`, nothing to edit); a CHANGELOG.md line under
  `# Upcoming Release` -> `## Features` (or `## Bugfixes`), replacing the lone `-` placeholder.
- Tests: `tests/tests.rs`, one `#[test] fn test_<feature>()` per behaviour, using `TestEnv`
  from `tests/testenv/mod.rs`. `assert_output` sorts and trims lines, so check exact bytes
  (trailing newline, NUL) with `assert_success_and_get_output` instead.

## Standing criteria

- Every error exits non-zero with a message on stderr; clap usage errors exit 2.
- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- Exit codes and stderr for every error, including output that fails to write (`> /dev/full`,
  `| head -0`).
- Overflow and huge inputs: numbers at the type's limit, more results than the 1000-entry
  output buffer and the 0x100 batch size in `src/walk.rs`.
- `--exec`, `--exec-batch` and `--format` accept hyphen-leading values, so a conflict test
  must put the new flag *before* them (`fd --new -x echo`), or terminate `-x` with `\;`.
- Ctrl-C mid-search: nothing partial or misleading is printed.
- A property test over generated fd arguments must say how many inputs gave non-empty results:
  stacking more than about three filters mostly compares empty output with empty output.
- The change follows the patterns around it (naming, registration, docs, changelog); anything
  the closest sibling option does that the new code should and doesn't is a finding.
