# Feature Flow: fd

## Kind

Existing codebase of a CLI; Rust, clap derive (`src/cli.rs`).

## Checks

- Full: `cargo test --locked`; `cargo clippy --all-targets --all-features -- -Dwarnings`; `cargo fmt -- --check` (from `.github/workflows/CICD.yml`)
- Targeted: `cargo test --test tests <name>`
- Run it: `cargo run -- <args>` or `target/debug/fd <args>`

## Conventions

- New flag: `src/cli.rs` (Opts, conflicts via clap attrs), `src/config.rs` + `src/main.rs` (construct_config) when the walker needs it, `doc/fd.1` (man page, `.TP` entry near related flags), `contrib/completion/_fd` (hand-written zsh; bash/fish/powershell are generated from clap), `CHANGELOG.md` under `# Upcoming Release` / `## Features`, tests in `tests/tests.rs` via `TestEnv` from `tests/testenv/mod.rs`.
- In tests and probes, `-x`/`-X` take every following word as the command's arguments until `;`, so end the command with `;` before testing flags placed after it.
- Output is written by the receiver in `src/walk.rs` (`ReceiverBuffer`); `--max-results` and `--quiet` are enforced there.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Every error exits non-zero with a message on stderr; clap usage errors exit 2.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog); anything the sibling flag does that the new code should and doesn't is a finding.
- Output to a closed or full stream (`> /dev/full`, `| head -0`) doesn't exit 0 silently on a real write error.
- Conflicting flags give a clap usage error (exit 2).
