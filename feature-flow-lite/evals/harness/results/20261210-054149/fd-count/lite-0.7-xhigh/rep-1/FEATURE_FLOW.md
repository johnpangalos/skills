# Feature Flow: fd

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

Existing codebase of a CLI: Rust, clap derive (`src/cli.rs`), integration tests that spawn the
built binary (`tests/tests.rs` + `tests/testenv`). MSRV is `rust-version` in `Cargo.toml`.

## Checks

- Full (CI, `.github/workflows/CICD.yml`, in order):
  - `cargo fmt -- --check`
  - `cargo clippy --all-targets --all-features -- -Dwarnings`
  - `cargo test --locked --all-features`
  - MSRV job: the same clippy and test on the toolchain in `rust-version` (when installed)
  - `make completions` (generates bash/fish/powershell completions from clap)
- Targeted: `cargo test --test tests <name_substring>`
- Run it: `cargo build && target/debug/fd <args>`; probe from a scratch dir outside the repo.

## Conventions

- New flag: field with doc comment in `Opts` (`src/cli.rs`; first line is `help`, the rest
  `long_help`), conflicts declared with clap (`conflicts_with*` or the `execs` group), field in
  `Config` (`src/config.rs`) set in `construct_config` (`src/main.rs`); man page entry in the
  OPTIONS list of `doc/fd.1`; zsh completion `contrib/completion/_fd` (hand-written, with
  exclusion groups); bash/fish/powershell completions are generated, nothing to edit; CHANGELOG
  bullet under `# Upcoming Release` → `## Features`; tests in `tests/tests.rs` using `TestEnv`.
- Output goes through `ReceiverBuffer` in `src/walk.rs` (buffering, `--quiet`,
  `--max-results`); `--exec`/`-X`/`-l` bypass it (`-l` is `-X ls -l` underneath).
- `assert_output` sorts and trims lines; check exact bytes with
  `assert_success_and_get_output` when the format itself matters.
- Everything after `-x`/`-X` belongs to the command until `;`, so a test that puts another
  flag after them needs the `;` terminator.

## Standing criteria

- The existing test suite still passes; a new public feature follows the Conventions above.
- Conflicting flags are clap usage errors (exit code 2, message on stderr).
- Write errors other than a broken pipe exit non-zero with `[fd error]: ...` on stderr; a
  broken pipe exits non-zero silently, as the existing output path does.

## Reviewer checklist

- The change follows the patterns around it (naming, clap attributes, help wording, docs,
  zsh completion, changelog); anything the sibling flag does that the new one should and
  doesn't is a finding.
- Exit codes and stderr for every error, including `> /dev/full` and `| head -0`.
- Interaction with `--color=always`, `--hyperlink`, `--max-buffer-time` (buffering vs
  streaming), more than 1000 results (`MAX_BUFFER_LENGTH`), and several search paths.
- Every flag combination the request rules out is rejected, in either argument order.
- Ctrl-C mid-run: probe with `timeout -s INT 0.3 fd ...`; a `&` job in a non-interactive
  shell ignores SIGINT, so `kill -INT` on it proves nothing.
