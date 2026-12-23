# Feature Flow: ripgrep

## Kind

Existing codebase of a CLI (`rg`) plus the library crates it is built from; Rust workspace.

## Checks

- Full (from `.github/workflows/ci.yml`):
  - `cargo test --workspace`
  - `cargo test --workspace --features pcre2`
  - `cargo fmt --all --check`
  - `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --document-private-items --workspace`
  - `ci/test-complete` (needs `zsh` and a built `rg`; compares `rg --help` with the zsh completion)
- Targeted: `cargo test -p grep-searcher <name>`, `cargo test --test integration <name>`,
  `cargo test --bin rg <name>`
- Run it: `cargo build && target/debug/rg`

## Conventions

- New flag: a unit struct, its `FLAGS` entry (alphabetical) and a `test_*` unit test in
  `crates/core/flags/defs.rs`; a field in `lowargs.rs` and `hiargs.rs`; a hand-written spec in
  `crates/core/flags/complete/rg.zsh`; `rgtest!` tests in `tests/feature.rs`; an entry in
  `CHANGELOG.md` under `TBD`. The man page, `--help` and the other completions are generated.
- New searcher option: field and default on `Config`, a documented `SearcherBuilder` setter and
  `Searcher` getter in `crates/searcher/src/searcher/mod.rs`, passed on in `HiArgs::searcher`.

## Standing criteria

- Every error exits with status 2 and prints a message on stderr.
- Results don't depend on the search strategy (mmap, buffered reads, slices, multi-line).

## Reviewer checklist

- The change follows the patterns around it: naming, registration, docs, changelog.
- Searches through mmap, `--no-mmap`, stdin, `-U`, `-z` and `--pre` agree with each other.
- Exit codes and stderr for every error, including helper commands that fail or are cut off.
