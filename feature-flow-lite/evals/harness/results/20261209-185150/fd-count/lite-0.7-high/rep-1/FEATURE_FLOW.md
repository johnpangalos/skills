# Feature Flow: fd

## Kind

CLI; Rust (clap derive), integration tests that spawn the built binary.

## Checks

- Full: `cargo test --locked`, `cargo clippy --all-targets --all-features -- -D warnings`, `cargo fmt -- --check`
- Targeted: `cargo test --test tests <name>`
- Run it: `cargo build && ./target/debug/fd <args>` (in a scratch dir outside the repo)

## Conventions

- New flag: `src/cli.rs` (doc comment = long help; conflicts declared with `conflicts_with*` so clap
  reports usage errors with exit code 2), wiring in `src/main.rs` (`construct_config`) and
  `src/config.rs`, behaviour in `src/walk.rs` (`ReceiverBuffer` for output-side flags),
  man page `doc/fd.1` (`.TP` / `.B \-\-flag` entries in option order), zsh completion
  `contrib/completion/_fd` (hand-written, with exclusion groups), CHANGELOG.md under
  `# Upcoming Release` / `## Features`, tests in `tests/tests.rs` using `TestEnv`.
- Bash/fish/PowerShell completions are generated from clap (`make completions`); no edits needed.

## Standing criteria

- Every error exits non-zero with a message on stderr; usage errors come from clap (exit 2).
- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- Output to a closed or full stream (`> /dev/full`, `| head -0`) exits non-zero with a message;
  a broken pipe exits 1 quietly, as plain `fd` does. Test a closed pipe deterministically with
  `std::io::pipe()` and a dropped reader, not `| head`.
- Conflicting flags give a clap usage error, in both argument orders.
- The new flag appears in `--help`, `doc/fd.1`, `contrib/completion/_fd` and CHANGELOG.
- Anything the sibling flag does that the new one should and doesn't is a finding.
