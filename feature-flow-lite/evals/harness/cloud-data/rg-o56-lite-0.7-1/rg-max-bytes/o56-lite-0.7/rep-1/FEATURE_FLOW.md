# Feature Flow: ripgrep

## Kind

Existing codebase: a Rust CLI (`rg`, in `crates/core`) plus the library crates it is built from (`crates/*`).

## Checks

- Full: `cargo test --workspace`
- Full: `cargo test --workspace --features pcre2`
- Full: `cargo fmt --all --check`
- Full: `cargo doc --no-deps --document-private-items --workspace`
- Full: `ci/test-complete` (needs zsh and a built `rg`; compares `rg --help` to the zsh completion)
- Targeted: `cargo test --test integration <name>`, `cargo test -p grep-searcher <name>`, `cargo test --bin rg <name>`
- Run it: `cargo build && target/debug/rg ...`

## Conventions

- New flag: a `Flag` impl with a `test_<flag>` parse test in `crates/core/flags/defs.rs` and an entry in its `FLAGS` list (both alphabetical), a field in `flags/lowargs.rs` and `flags/hiargs.rs`, a line in `flags/complete/rg.zsh`, tests in `tests/feature.rs`, an entry in `CHANGELOG.md`. The man page, `--help` and the bash, fish and PowerShell completions are generated from the `Flag` impl.
- New searcher option: a `Config` field with its default, a documented `SearcherBuilder` setter and a `Searcher` getter in `crates/searcher/src/searcher/mod.rs`, tests in the same file.
- Changelog: under the `TBD` section at the top, grouped as in past releases ("Feature enhancements:", "Bug fixes:").

## Standing criteria

- The existing test suite still passes.
- Output without the new flag doesn't change.
- Errors exit with status 2 and a message on stderr.

## Reviewer checklist

- The change follows the patterns around it: naming, registration, docs, changelog.
- Search options behave the same with `--mmap`, `--no-mmap`, stdin, `-U`, `-z`, `--pre` and transcoding.
- Stopping early on `-z` or `--pre` output kills the child with a broken pipe; that must not surface as an error.
