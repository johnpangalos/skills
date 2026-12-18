# Review

<!-- Read by code review tools and by feature-flow's review. Keep the last line. -->

A finding is something that would make this change wrong to merge: behavior that is wrong or
contradicts the request, a regression, a failing check, a convention the repo follows that the
change skips, docs or help text the code doesn't back, or new behavior without a test.

- Give a file and a line as evidence for every finding, and a command and its output when you
  reproduced it.
- When a problem follows a pattern, say where else the pattern occurs, so the fix covers all of it.
- Skip lockfiles, generated files, and anything `scripts/check.sh` already checks.

## What to check here

<The items a reviewer checks on every change in this repo. Start from the kind's block below, drop
what doesn't apply, and add what this project has taught (a bug a reviewer missed, a check a
maintainer asked for).>

<!-- Defaults by kind. Copy the block for this project's kind above, then delete this comment.

Website: keyboard navigation and visible focus; 360px width without sideways scrolling; form labels
  and errors; nothing decorative that looks interactive; filter, sort or search state in the URL; a
  form submits somewhere real or says plainly that it's a demo; content real enough to judge the
  design. Tests that prove these load the page in a headless browser.
HTTP server: graceful shutdown and server timeouts; request body limits with the right status
  (413); JSON errors for unknown routes and wrong methods (404/405 with Allow); content types;
  concurrent writes.
CLI, or anything that stores data: dates in the user's local time zone; overflow on large inputs;
  atomic writes; concurrent invocations (file locking); a missing or corrupt data file; exit codes
  and stderr for every error.
Library, or an existing codebase: the change follows the patterns around it (naming,
  registration, docs, changelog); anything the closest existing sibling does that the new code
  should and doesn't.
-->

Report five nits at most.
