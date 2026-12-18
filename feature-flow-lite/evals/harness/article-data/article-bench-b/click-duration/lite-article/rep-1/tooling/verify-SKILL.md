---
name: verify
description: Run this project the way a user would, to check a change works end to end. Use before calling a change done, and when probing it for failures.
---

# Verify

Click is a library, so "running it" means writing a tiny command and calling it from a shell.

1. From a fresh clone: `uv sync` (or use the existing `.venv`), then `.venv/bin/python -c "import click; print(click.__file__)"`
   must point at `src/click`, not a system copy.
2. Write a throwaway script outside the repo (in `$TMPDIR`) that defines a `@click.command()` using
   the changed feature, ending with `if __name__ == "__main__": cli()`.
3. Run it with `.venv/bin/python $TMPDIR/demo.py <args>` and with `--help`; check stdout, stderr
   and `echo $?`.
4. Something that should fail: pass a bad value to a typed option, e.g. `--count abc` on an
   `int` option. Expected: `Error: Invalid value for '--count': 'abc' is not a valid integer.` on
   stderr, exit code 2, no traceback.

This exercises a change; it doesn't replace its tests.
