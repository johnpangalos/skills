#!/bin/bash
# build just and run the black-box [dotenv] tests against it
set -u
cargo build -q 2>&1 | grep -A8 "^error" | head -20
[ "${PIPESTATUS[0]}" -eq 0 ] || exit 1
python3 "$HIDDEN/check_dotenv_attribute.py" "${CARGO_TARGET_DIR:-target}/debug/just"
