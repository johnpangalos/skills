# Feature Flow: fd

## Kind

Existing codebase of a CLI; Rust, clap derive (`src/cli.rs`), walker/output in `src/walk.rs`.

## Checks

- Full (as CI runs them):
  - `cargo fmt -- --check`
  - `cargo clippy --all-targets --all-features -- -Dwarnings`
  - `cargo test --locked`
- Targeted: `cargo test --test tests <name>`
- Run it: `cargo build && ./target/debug/fd <args>`

## Conventions

- New flag: `src/cli.rs` (clap attrs, conflicts declared there), `src/config.rs` + `src/main.rs`
  (construct_config) when the walker needs it, `doc/fd.1` man page entry next to related
  options, `contrib/completion/_fd` (hand-written zsh completion; bash/fish/ps1 are generated
  from clap), `CHANGELOG.md` under `# Upcoming Release` → `## Features`, tests in
  `tests/tests.rs` using `TestEnv`.
- In tests: `-x`/`-X` swallow every following arg until `;`, and a file given as a search path
  is skipped with an error, so neither counts as a search root.
- Output errors: a broken pipe exits 1 silently (deliberate); other write errors print
  `Could not write to output: …` and exit 1. A closed stdout (`>&-`) exits 0 (Rust std).

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Every error exits non-zero with a message on stderr; clap usage errors exit 2.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog, zsh
  completion exclusion groups); anything the sibling flag does that the new code should and
  doesn't is a finding.
- Output to a full or closed stream (`> /dev/full`, `| head -0`); exit codes and stderr for
  every error.
