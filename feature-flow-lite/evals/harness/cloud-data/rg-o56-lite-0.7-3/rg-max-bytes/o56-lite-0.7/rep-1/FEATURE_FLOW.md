# Feature Flow: ripgrep

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase: Rust CLI (`rg`, in `crates/core`) on top of a workspace of library crates.

## Checks

- Full:
  - `cargo test --workspace`
  - `cargo test --workspace --features pcre2`
  - `cargo fmt --all --check`
  - `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --document-private-items --workspace`
  - `ci/test-complete` (needs zsh; compares `rg --help` to `complete/rg.zsh`)
- Targeted: `cargo test --test integration <name>`, `cargo test -p grep-searcher <name>`,
  `cargo test --bin rg <name>`
- Run it: `cargo build && target/debug/rg ...`

## Conventions

- New flag: a `Flag` impl and parsing test in `crates/core/flags/defs.rs` (alphabetical, also in
  `FLAGS`), a field in `lowargs.rs` and `hiargs.rs`, a hand-written entry in
  `crates/core/flags/complete/rg.zsh`, integration tests in `tests/feature.rs`, and an entry
  under "Feature enhancements" of the TBD version in `CHANGELOG.md`. The man page, `--help` and
  the other completions are generated from the `Flag` impl.
- New searcher option: a `Config` field, a documented `SearcherBuilder` setter, a getter on
  `Searcher`, unit tests in the same file.
- `AI_POLICY.md`: a human must understand and submit the change; don't open PRs or write to
  maintainers from an agent.

## Standing criteria

- The existing test suite still passes unmodified.
- Every error exits with status 2 and a message on stderr.
- Searching gives the same result with and without memory maps, from stdin, and with `-U`.

## Reviewer checklist

- The change follows the patterns around it: naming, order, registration, docs, changelog.
- Anything the closest sibling flag or option does that the new one should and doesn't.
- `-z` and `--pre` when the child process is stopped before it has written everything.
- `--files-without-match`, `--count`, `--json` and `--stats` with the new flag.
