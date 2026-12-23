"""Black-box tests for `rg --max-bytes`: python3 check_max_bytes.py <path to rg>

The oracle: searching with --max-bytes N must print what searching a copy cut to N bytes prints."""

import gzip
import json
import os
import pathlib
import random
import subprocess
import sys
import tempfile

RG = os.path.abspath(sys.argv[1])
failures, passed = [], 0


def rg(*args, cwd, stdin=None):
    kw = {"input": stdin} if stdin is not None else {"stdin": subprocess.DEVNULL}
    p = subprocess.run([RG, "--no-config", *args], cwd=cwd, capture_output=True, timeout=60, **kw)
    return p.returncode, p.stdout, p.stderr


def check(name, ok, detail=""):
    global passed
    passed += bool(ok)
    if not ok:
        failures.append(name)
        print(f"FAIL {name}: {detail}"[:600])


def same(name, args, limit, data, root, file="f", stdin=False):
    """rg --max-bytes on the full data against plain rg on the data cut to the limit."""
    full, cut = root / "full", root / "cut"
    for d, content in ((full, data), (cut, data[:limit])):
        d.mkdir(exist_ok=True)
        (d / file).write_bytes(content)
    target = "-" if stdin else file
    got = rg(*args, f"--max-bytes={limit}", target, cwd=full, stdin=data if stdin else None)
    want = rg(*args, target, cwd=cut, stdin=data[:limit] if stdin else None)
    check(f"{name} --max-bytes={limit}", got[:2] == want[:2], f"got {got}, want {want[:2]}")


random.seed(3)
lines = [random.choice(["foo", "bar", "foo bar", "", "quux foo", "naïve foo", "x" * 40]) for _ in range(60)]
text = "\n".join(lines).encode() + b"\n"
MODES = {
    "default": [], "mmap": ["--mmap"], "no-mmap": ["--no-mmap"],
    "multiline": ["-U"], "multiline mmap": ["-U", "--mmap"], "multiline no-mmap": ["-U", "--no-mmap"],
}
with tempfile.TemporaryDirectory() as tmp:
    root = pathlib.Path(tmp)
    limits = [0, 1, 3, 4, 5, 57, 200, len(text) - 1, len(text), len(text) + 1, 2**40]
    for mode, flags in MODES.items():
        for limit in limits:
            same(f"{mode}: foo -n", [*flags, "-nH", "foo"], limit, text, root)
        for args in (["-c", "foo"], ["-vn", "foo"], ["-nC1", "bar"], ["-ob", "foo"], ["-m2", "foo"], ["-l", "quux"], ["--files-without-match", "quux"]):
            same(f"{mode}: {' '.join(args)}", [*flags, *args], 150, text, root)
        same(f"{mode}: utf-16", [*flags, "-n", "foo"], 300, "\n".join(lines).encode("utf-16"), root)
        same(f"{mode}: NUL after the limit isn't binary", [*flags, "-n", "foo"], 100, text[:200] + b"\0" * 50 + text, root)
        same(f"{mode}: NUL inside the limit", [*flags, "-n", "foo"], 400, text[:200] + b"\0" * 50 + text, root)
    for limit in limits:
        for flags in ([], ["-U"]):
            same(f"stdin {flags}", [*flags, "-n", "foo"], limit, text, root, stdin=True)
    for flags in ([], ["-U"], ["--mmap"]):
        same(f"a match across the limit {flags}", [*flags, "foobar"], 5, b"xxfoobar\n", root)
        same(f"multi-line match cut by the limit {flags}", ["-U", *flags, r"foo\nbar"], 6, b"foo\nbar\n", root)

    # the limit is per file, not for the whole search
    many = root / "many"
    many.mkdir()
    for i in range(20):
        (many / f"{i:02}").write_bytes(b"foo\nfoo\n")
    code, out, _ = rg("-c", "--sort=path", "--max-bytes=4", "foo", cwd=many)
    check("the limit is per file", out == b"".join(b"%02d:1\n" % i for i in range(20)), out)

    # compressed and preprocessed input: the limit is on what gets searched, and stopping early isn't an error
    z = root / "z"
    z.mkdir()
    big = b"foo\n" * 2_000_000
    (z / "a.gz").write_bytes(gzip.compress(big))
    for flags in (["-z"], ["-z", "-U"], ["--pre=cat"]):
        name = "a.gz" if "-z" in flags else "plain"
        (z / "plain").write_bytes(big)
        code, out, err = rg(*flags, "-c", "--max-bytes=40", "foo", name, cwd=z)
        check(f"{flags} searches the first 40 bytes, without an error", (code, out.strip(), err) == (0, b"10", b""), (code, out, err))

    # what the summary says was searched
    (root / "s").write_bytes(text)
    for flags in ([], ["--mmap"], ["-U"]):
        code, out, _ = rg("--json", *flags, "--max-bytes=100", "foo", "s", cwd=root)
        end = [json.loads(l) for l in out.splitlines() if b'"type":"end"' in l]
        n = end[0]["data"]["stats"]["bytes_searched"] if end else None
        check(f"--json {flags} bytes_searched is at most the limit", n is not None and 0 < n <= 100, n)

    for bad in ("-1", "x", ""):
        code, _, err = rg(f"--max-bytes={bad}", "foo", "s", cwd=root)
        check(f"--max-bytes={bad} is an error", code == 2 and err, (code, err))
    code, out, _ = rg("--max-bytes=1", "--max-bytes=4000", "-c", "foo", "s", cwd=root)
    check("the last --max-bytes wins", code == 0, (code, out))

print(f"{passed} passed, {len(failures)} failed")
sys.exit(bool(failures))
