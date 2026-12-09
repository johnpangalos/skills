# cache_lock.sh, sourced by the setup scripts: lock_cache <path> takes an exclusive lock on <path>
# so parallel runs don't clone, fetch or rebuild the same cache at once; unlock_cache <path>
# releases it. With flock (Linux) the lock goes when the shell exits, however it exits. Without
# it (macOS) a lock directory stands in, removed on exit; a run killed with SIGKILL leaves
# <path>.lockdir behind, and removing it by hand frees the cache.
lock_cache() {
  mkdir -p "$(dirname "$1")"
  if command -v flock >/dev/null; then
    exec 9>"$1.lock"
    flock 9
  else
    until mkdir "$1.lockdir" 2>/dev/null; do sleep 1; done
    trap "rmdir '$1.lockdir' 2>/dev/null" EXIT
  fi
}

unlock_cache() {
  if command -v flock >/dev/null; then
    flock -u 9
    exec 9>&-
  else
    rmdir "$1.lockdir"
    trap - EXIT
  fi
}
