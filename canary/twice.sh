#!/usr/bin/env bash
# Print twice the number printed by canary/once.sh, and nothing else.
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
n="$(bash "$dir/once.sh")"
echo $((n * 2))
