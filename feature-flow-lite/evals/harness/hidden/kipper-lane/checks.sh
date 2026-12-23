#!/bin/bash
# checks.sh <check>: the kipper-lane outcome checks, run in the workspace
HIDDEN=$(cd "$(dirname "$0")" && pwd)
export NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}"
[ -f index.html ] || { echo "no index.html at the root"; exit 1; }
exec node "$HIDDEN/app.js" check "$1"
