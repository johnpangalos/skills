# Feature Flow: ripgrep

## Kind

Existing codebase: a Rust CLI (`rg`, in `crates/core`) and the library crates it is built on.

## Checks

- Full:
  - `cargo build --workspace`
  - `cargo test --workspace` (CI also runs it with `--features pcre2`)
  - `ci/test-complete` (needs zsh; compares `rg --help` with the zsh completion)
  - `cargo fmt --all --check`
  - `cargo doc --no-deps --document-private-items --workspace` (CI denies warnings)
- Targeted: `cargo test --test integration <name>`, `cargo test -p grep-searcher <name>`
- Run it: `cargo run -- <args>` or `target/debug/rg`

## Conventions

- New flag: a `Flag` impl with a `test_<flag>` unit test in `crates/core/flags/defs.rs`, listed in
  `FLAGS` there; fields in `flags/lowargs.rs` and `flags/hiargs.rs`; `flags/complete/rg.zsh`
  (bash, fish, PowerShell, man page and `--help` are generated); `rgtest!` tests in
  `tests/feature.rs`; an entry in `CHANGELOG.md` under `TBD`.
- New searcher option: `Config` field, `SearcherBuilder` setter and `Searcher` getter in
  `crates/searcher/src/searcher/mod.rs`, each documented.

## Standing criteria

- The existing test suite still passes.
- Every error exits non-zero with a message on stderr.

## Reviewer checklist

- Memory map, `--no-mmap`, stdin, `-U`, `-z` and `--pre` give the same results.
- `-z` and `--pre` run child processes: stopping early must not surface as an error.
- A new flag does what its closest existing flag does, wherever that one appears.
