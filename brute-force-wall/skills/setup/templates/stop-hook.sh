#!/bin/sh
# brute-force-wall's Stop hook, installed by brute-force-wall:setup as .claude/hooks/bfw-stop.sh.
# When Claude tries to end its turn it runs scripts/check.sh:
#   passes        → exit 0, Claude may stop.
#   fails         → exit 2 with the check's last 40 lines on stderr; Claude reads them and keeps
#                   working.
#   fails 3 times → the 4th exits 0 with a note, so a check Claude can't fix doesn't loop
#                   forever. Failing code can get through this way: CI re-runs the checks.
# The try count is per session and lives in $TMPDIR, outside the repo, so the hook never adds
# an untracked file (a cloud session's own Stop hook would push it). No check.sh → exit 0.
dir=${CLAUDE_PROJECT_DIR:-$(pwd)}
check="$dir/scripts/check.sh"
session=$(cat | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 | tr -c 'A-Za-z0-9_-' '_' | cut -c 1-100)
[ -n "$session" ] || session=unknown
counter="${TMPDIR:-/tmp}/bfw-stop-$session"
if [ ! -f "$check" ]; then
  echo "bfw: no scripts/check.sh in $dir, so nothing was checked" >&2
  echo ok
  exit 0
fi
log="$counter.log"
[ -d "${TMPDIR:-/tmp}" ] || log=/dev/null
if (cd "$dir" && if [ -x "$check" ]; then "$check"; else sh "$check"; fi) > "$log" 2>&1; then
  rm -f "$counter" "$log"
  echo ok
  exit 0
fi
tries=$(( $(cat "$counter" 2>/dev/null || echo 0) + 1 ))
if [ "$tries" -gt 3 ]; then
  rm -f "$counter" "$log"
  echo "bfw: scripts/check.sh still fails after 3 tries; giving up so the turn can end. CI re-runs the checks before merge." >&2
  echo ok
  exit 0
fi
if ! echo "$tries" 2>/dev/null > "$counter"; then
  # Without a count the hook could send Claude back forever. Let it stop instead.
  echo "bfw: scripts/check.sh failed, but the hook can't keep count in ${TMPDIR:-/tmp}, so it lets the turn end. CI re-runs the checks." >&2
  echo ok
  exit 0
fi
echo "bfw: scripts/check.sh failed (try $tries of 3). Fix what it reports, then finish:" >&2
tail -n 40 "$log" >&2
echo failed
exit 2
