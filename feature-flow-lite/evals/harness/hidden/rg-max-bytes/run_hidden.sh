#!/bin/bash
# build rg, run the black-box --max-bytes tests against it, then the library test from inside the searcher crate
set -u
cargo build -q 2>&1 | grep -A8 "^error" | head -20
[ "${PIPESTATUS[0]}" -eq 0 ] || exit 1
python3 "$HIDDEN/check_max_bytes.py" target/debug/rg; status=$?
made=0; [ -d crates/searcher/tests ] || made=1
mkdir -p crates/searcher/tests; cp "$HIDDEN/zz_max_bytes_hidden.rs" crates/searcher/tests/
cargo test -q -p grep-searcher --test zz_max_bytes_hidden 2>&1 | grep -vE "^$|warning" | tail -12; lib=${PIPESTATUS[0]}
rm -f crates/searcher/tests/zz_max_bytes_hidden.rs; [ $made = 1 ] && rmdir crates/searcher/tests
[ "$status" -eq 0 ] && [ "$lib" -eq 0 ]
