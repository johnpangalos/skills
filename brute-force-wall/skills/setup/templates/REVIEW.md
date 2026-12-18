# Review rules

The reviewer reads this file from the base branch, never from the change under review, so a
change can't loosen the rules that judge it.

## What counts as a failure

{{FAILURES}}

## Evidence

Each finding names the file and line and gives the input that shows it. A finding nobody can
reproduce is a question, not a failure.

## Patterns that recur here

{{PATTERNS}}

## Already checked elsewhere

CI and `scripts/check.sh` run: {{CI_CHECKS}}. Don't report what they already catch.

## Nits

At most 5, after every failure. A nit never blocks a merge.
