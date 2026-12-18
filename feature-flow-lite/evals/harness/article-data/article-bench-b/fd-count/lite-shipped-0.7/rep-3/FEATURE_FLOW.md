# Feature Flow: fd

## Kind

CLI; Rust (clap derive), integration tests drive the built binary.

## Checks

- Full: `cargo test --locked`; `cargo clippy --all-targets --all-features -- -D warnings`; `cargo fmt -- --check` (CI: .github/workflows/CICD.yml)
- Targeted: `cargo test --test tests <name>`
- Run it: `cargo run -- <args>` (or `target/debug/fd`)

## Conventions

- New flag: `src/cli.rs` (doc comment = long help, `help =` short help, conflicts declared on the arg), `src/config.rs` + `src/main.rs` (`construct_config`) when the walker needs it, `doc/fd.1`, `contrib/completion/_fd` (hand-written zsh, with exclusion groups mirroring clap conflicts; bash/fish are generated), `CHANGELOG.md` under `# Upcoming Release` → `## Features`, tests in `tests/tests.rs` using `TestEnv`.

## Standing criteria

- Every error exits non-zero with a message on stderr.
- The existing test suite still passes; a new public feature follows the Conventions above.

## Reviewer checklist

- Exit codes and stderr for every error; output to `/dev/full` fails with a message.
- Overflow / zero / huge values for numeric options (`--max-results=0` means unlimited).
- Conflicting flags give a usage error (exit 2) in clap and in the zsh completion's exclusion groups.
- The change follows the patterns around it (naming, docs, changelog); anything the sibling flag does that the new one should and doesn't is a finding.
