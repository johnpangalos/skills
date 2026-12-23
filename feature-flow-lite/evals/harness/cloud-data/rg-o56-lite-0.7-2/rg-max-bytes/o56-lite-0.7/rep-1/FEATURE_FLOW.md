# Feature Flow: ripgrep

## Kind

existing codebase of a CLI plus libraries; Rust workspace (`rg` in `crates/core`, `grep-*` and `ignore` in `crates/*`)

## Checks

- Full:
  - `cargo test --workspace`
  - `cargo test --workspace --features pcre2`
  - `ci/test-complete` (needs `zsh` and a built `rg`)
  - `cargo doc --no-deps --document-private-items --workspace` (CI sets `RUSTDOCFLAGS=-D warnings`)
  - `cargo fmt --all --check`
- Targeted: `cargo test --test integration <name>`, `cargo test -p grep-searcher <name>`, `cargo test --bin rg <name>`
- Run it: `target/debug/rg`

## Conventions

- New flag: `crates/core/flags/defs.rs` (struct, `FLAGS` entry, `test_<flag>` parse test; both alphabetical), `lowargs.rs`, `hiargs.rs`, `crates/core/flags/complete/rg.zsh`, `CHANGELOG.md` under `TBD`, integration tests in `tests/feature.rs`. The man page and the other completions are generated from `defs.rs`.
- New searcher option: `Config` field, `SearcherBuilder` setter and `Searcher` getter in `crates/searcher/src/searcher/mod.rs`, with unit tests in the same file.

## Standing criteria

- The existing test suite still passes.
- Every error exits non-zero (2) with a message on stderr.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, changelog).
- Anything the sibling flag or option does that the new one should and doesn't is a finding.
- Results agree across `--mmap`, `--no-mmap`, stdin, `-U`, `-z` and `--pre`.
