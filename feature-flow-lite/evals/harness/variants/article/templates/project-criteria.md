# Feature Flow: <project name>

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: hold only what can't be read from the code. The checks live in
scripts/check.sh, the reviewer's checklist in REVIEW.md, and how to run the project in
.claude/skills/verify/SKILL.md. Keep it short; a line nobody would act on is noise. -->

## Kind

<one line: website | HTTP server | CLI | library | existing codebase of <kind>; language and
framework>

## Conventions

<What a new feature of each kind touches here, found from how the last few were added
(`git log --stat`): changelog entry and its format, docs pages, man page, shell completions,
README tables, registries, where its tests live and how they're named. One line per kind of
change, e.g. "New flag: src/cli.rs, doc/man.md, contrib/completions/*, CHANGELOG.md under
Unreleased, tests in tests/cli.rs".>

## Standing criteria

<Requirements every change here must meet whether or not the request says so, each with its
reason. They go into every acceptance criteria list. Start from the kind's defaults below and drop
what doesn't apply.>

<!-- Defaults by kind. Copy the block for this project's kind above, then delete this comment.

Website: 360px wide without sideways scrolling, because phones; filter, sort or search state lives
  in the URL, so a result can be bookmarked and shared. "Every feature works with JavaScript off"
  only if the request or the project asks for it.
HTTP server: JSON errors with the right status for unknown routes and wrong methods, because
  clients parse them.
CLI, or anything that stores data: dates in the user's local time zone; every error exits non-zero
  with a message on stderr, because scripts check the exit code.
Library, or an existing codebase: the existing test suite still passes; a new public feature
  follows the Conventions above.
-->
