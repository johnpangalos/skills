#!/bin/bash
# seeds the recipes fixture repo so prompts about the site have something to land on
set -euo pipefail
src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../fixtures/recipes"
tar -C "$src" --exclude node_modules -cf - . | tar -xf -
git init -q -b main
git add -A
git -C . -c user.name=eval -c user.email=eval@example.invalid commit -qm fixture
