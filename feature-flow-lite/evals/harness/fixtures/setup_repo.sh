#!/bin/bash
# setup_repo.sh <url> <commit>: check out a repo at a pinned commit into the current (empty) dir,
# then install its dependencies. Clones are cached under ~/.cache/ff-evals so later runs are fast;
# a lock on the cache keeps parallel runs from cloning or fetching into it at once.
set -euo pipefail
. "$(dirname "$0")/cache_lock.sh"
url=$1 commit=$2
name=$(basename "$url" .git)
cache="${FF_EVALS_CACHE:-$HOME/.cache/ff-evals}/$name"
lock_cache "$cache"
if [ ! -d "$cache/.git" ]; then
  git clone -q --depth 50 "$url" "$cache"
fi
git -C "$cache" cat-file -e "$commit^{commit}" 2>/dev/null || git -C "$cache" fetch -q --depth 200 origin
git clone -q --no-checkout "$cache" .
unlock_cache "$cache"
git remote remove origin
git checkout -q -B main "$commit"
case "$name" in
  chi) go mod download 2>/dev/null ;;
  # copies, not links into the shared store, so a build that edits node_modules changes only itself
  comp0) pnpm install -s --frozen-lockfile --prefer-offline --config.package-import-method=copy >/dev/null ;;
  # pnpm 12 stops on build scripts it was not told about; the blog runs without them
  blog.pangalos.dev) pnpm install -s --frozen-lockfile --prefer-offline >/dev/null 2>&1 || [ -x node_modules/.bin/astro ] ;;
  click) uv sync -q --frozen ;;
  hono) pnpm install -s --frozen-lockfile --prefer-offline >/dev/null && pnpm run -s build >/dev/null ;;  # its build tests read dist/
  datasette) uv sync -q ;;  # the repo ships no lockfile
  fd|ripgrep)
    # seed target/ from a cached build so each run only recompiles the repo's own crates
    [ -d "$cache.target" ] && cp -r "$cache.target" target
    cargo build -q --tests 2>/dev/null
    if [ ! -d "$cache.target" ]; then
      # publish under a temp name, then rename, so a run never copies a half-written cache
      tmp=$(mktemp -d "$cache.target.XXXXXX")
      cp -r target/. "$tmp"
      mv -T "$tmp" "$cache.target" 2>/dev/null || rm -rf "$tmp"
    fi ;;
esac
