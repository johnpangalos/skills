"""Black-box tests for just's `[dotenv(path=PATH)]` attribute: python3 check_dotenv_attribute.py <path to just>"""

import json
import os
import pathlib
import subprocess
import sys
import tempfile

JUST = os.path.abspath(sys.argv[1])
CLEAN = {k: v for k, v in os.environ.items() if not k.startswith("JUST") and k not in ("KEY", "OTHER", "MODULE")}
failures, passed = [], 0


def just(files, *args, env=None, cwd="."):
    """Run just in a new directory holding `files`; returns (exit code, stdout, stderr, the directory)."""
    root = pathlib.Path(tempfile.mkdtemp(dir=TMP))
    for name, text in files.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text)
    return again(root, *args, env=env, cwd=cwd)


def again(root, *args, env=None, cwd="."):
    p = subprocess.run([JUST, *args], cwd=root / cwd, env={**CLEAN, **(env or {})}, stdin=subprocess.DEVNULL,
                       capture_output=True, text=True, timeout=60)
    return p.returncode, p.stdout, p.stderr, root


def check(name, ok, detail=""):
    global passed
    passed += bool(ok)
    if not ok:
        failures.append(name)
        print(f"FAIL {name}: {detail}"[:700])


def prints(name, want, files, *args, **kw):
    code, out, err, _ = just(files, *args, **kw)
    check(name, code == 0 and out == want, f"want {want!r}, got {(code, out, err)}")


def fails(name, files, *args, mentions=(), **kw):
    code, out, err, _ = just(files, *args, **kw)
    ok = code != 0 and out == "" and "panicked" not in err and all(m in err for m in mentions)
    check(name, ok, f"want an error that mentions {list(mentions)}, got {(code, out, err)}")


SHOW = "@echo ${KEY-unset}"

with tempfile.TemporaryDirectory() as TMP:
    F = {".env": "KEY=file\n"}

    # where the variables can be seen
    prints("a command", "file\n", {**F, "justfile": f"[dotenv(path='.env')]\na:\n  {SHOW}\n"})
    prints("env()", "file\n", {**F, "justfile": "[dotenv(path='.env')]\na:\n  @echo {{ env('KEY') }}\n"})
    prints("a backtick", "file\n", {**F, "justfile": "[dotenv(path='.env')]\na:\n  @echo {{ `echo $KEY` }}\n"})
    prints("shell()", "file\n", {**F, "justfile": "[dotenv(path='.env')]\na:\n  @echo {{ shell('echo $KEY') }}\n"})
    prints("a shebang recipe", "file file\n", {**F, "justfile": "[dotenv(path='.env')]\na:\n  #!/bin/sh\n  echo $KEY {{ env('KEY') }}\n"})
    prints("a script recipe", "file file\n", {**F, "justfile": "[script('sh')]\n[dotenv(path='.env')]\na:\n  echo $KEY {{ env('KEY') }}\n"})
    code, out, err, _ = just({**F, "justfile": "[dotenv(path='.env')]\na:\n  echo {{ env('KEY') }}\n"}, "--dry-run")
    check("--dry-run shows the command with its values", code == 0 and "echo file" in err, (code, out, err))

    # the path is an expression
    many = {".a.env": "KEY=1\n", ".b.env": "KEY=2\n"}
    prints("a path from a parameter", "1\n2\n", {**many, "justfile": f"[dotenv(path='.' + which + '.env')]\nr which:\n  {SHOW}\n"}, "r", "a", "r", "b")
    prints("a path from a variable", "2\n", {**many, "justfile": f"w := 'b'\n[dotenv(path='.' + w + '.env')]\nr:\n  {SHOW}\n"})
    prints("a path from an overridden variable", "1\n", {**many, "justfile": f"w := 'b'\n[dotenv(path='.' + w + '.env')]\nr:\n  {SHOW}\n"}, "w=a", "r")
    prints("a path from a lazy variable", "2\n", {**many, "justfile": f"set lazy\nw := 'b'\n[dotenv(path='.' + w + '.env')]\nr:\n  {SHOW}\n"})
    prints("a path from a function call", "2\n", {**many, "justfile": f"[dotenv(path=env('W', '.b.env'))]\nr:\n  {SHOW}\n"})
    fails("an undefined variable in the path is reported before anything runs",
          {"justfile": "ok:\n  @echo ok\n[dotenv(path=nope)]\nr:\n  @echo r\n"}, "ok", mentions=["nope"])

    # only the recipe with the attribute
    deps = f"""
main: before && after
  {SHOW}
before:
  {SHOW}
after:
  {SHOW}
"""
    on = lambda recipe: {**F, "justfile": deps.replace(f"\n{recipe}:", f"\n[dotenv(path='.env')]\n{recipe}:")}
    prints("dependencies don't get the variables", "unset\nfile\nunset\n", on("main"))
    prints("a recipe doesn't get its prior dependency's variables", "file\nunset\nunset\n", on("before"))
    prints("a recipe doesn't get its subsequent dependency's variables", "unset\nunset\nfile\n", on("after"))
    prints("recipes run later don't get the variables", "file\nunset\n",
           {**F, "justfile": f"[dotenv(path='.env')]\na:\n  {SHOW}\nb:\n  {SHOW}\n"}, "a", "b")
    prints("a dependency run with two paths", "1\n2\nunset\n",
           {**many, "justfile": f"m: (r 'a') (r 'b')\n  {SHOW}\n[dotenv(path='.' + w + '.env')]\nr w:\n  {SHOW}\n"}, "m")

    # alongside the module's environment file
    both = {".env": "KEY=module\nMODULE=module\n", "r.env": "KEY=recipe\nOTHER=recipe\n"}
    show = "@echo $KEY $MODULE ${OTHER-unset}"
    prints("the recipe's file wins over the module's, and adds to it", "recipe module recipe\nmodule module unset\n",
           {**both, "justfile": f"set dotenv-load\n[dotenv(path='r.env')]\na:\n  {show}\nb:\n  {show}\n"}, "a", "b")
    prints("env() with a module file", "recipe module\n",
           {**both, "justfile": "set dotenv-load\n[dotenv(path='r.env')]\na:\n  @echo {{ env('KEY') }} {{ env('MODULE') }}\n"})

    # precedence
    pair = "@echo $KEY {{ env('KEY') }}"
    prints("the process's environment wins", "process process\n",
           {**F, "justfile": f"[dotenv(path='.env')]\na:\n  {pair}\n"}, env={"KEY": "process"})
    prints("the file wins with dotenv-override", "file file\n",
           {**F, "justfile": f"set dotenv-override\nset dotenv-filename := 'none'\n[dotenv(path='.env')]\na:\n  {pair}\n"}, env={"KEY": "process"})
    for kind, body in (("a command", ""), ("a script", "#!/bin/sh\n  ")):
        line = body + (SHOW if not body else SHOW[1:])
        prints(f"an exported variable wins, {kind}", "exported\n", {**F, "justfile": f"export KEY := 'exported'\n[dotenv(path='.env')]\na:\n  {line}\n"})
        prints(f"set export wins, {kind}", "exported\n", {**F, "justfile": f"set export\nKEY := 'exported'\n[dotenv(path='.env')]\na:\n  {line}\n"})
        prints(f"an exported parameter wins, {kind}", "argument\n", {**F, "justfile": f"[dotenv(path='.env')]\na $KEY:\n  {line}\n"}, "a", "argument")
        prints(f"[env] wins, {kind}", "attribute\n", {**F, "justfile": f"[env('KEY', 'attribute')]\n[dotenv(path='.env')]\na:\n  {line}\n"})
        prints(f"unexport removes it, {kind}", "unset\n", {**F, "justfile": f"unexport KEY\n[dotenv(path='.env')]\na:\n  {line}\n"})

    # what the path is relative to
    places = {"justfile": "", ".env": "KEY=root\n", "sub/.env": "KEY=sub\n", "sub/x": ""}
    at = lambda text: {**places, "justfile": text}
    prints("run from a subdirectory", "root\n", at(f"[dotenv(path='.env')]\na:\n  {SHOW}\n"), cwd="sub")
    prints("[no-cd]", "root\n", at(f"[no-cd]\n[dotenv(path='.env')]\na:\n  {SHOW}\n"), cwd="sub")
    prints("[working-directory]", "root\n", at(f"[working-directory('sub')]\n[dotenv(path='.env')]\na:\n  {SHOW}\n"))
    prints("set working-directory", "sub\n", at(f"set working-directory := 'sub'\n[dotenv(path='.env')]\na:\n  {SHOW}\n"))
    prints("--working-directory", "sub\n", at(f"[dotenv(path='.env')]\na:\n  {SHOW}\n"), "--justfile", "justfile", "--working-directory", "sub")
    module = {**places, "justfile": "mod sub\n", "sub/mod.just": f"[dotenv(path='.env')]\na:\n  {SHOW}\n"}
    prints("a submodule", "sub\n", module, "sub::a")
    outside = pathlib.Path(TMP) / "outside.env"
    outside.write_text("KEY=outside\n")
    prints("an absolute path", "outside\n", at(f"[dotenv(path='{outside}')]\na:\n  {SHOW}\n"))

    # errors, and when there are none
    missing = {"justfile": "[dotenv(path='gone.env')]\na:\n  @echo ran\nb:\n  @echo b\n"}
    fails("a missing file", missing, "a", mentions=["gone.env"])
    prints("a missing file of a recipe that isn't run", "b\n", missing, "b")
    fails("a missing file with a module file", {**F, "justfile": "set dotenv-load\n[dotenv(path='gone.env')]\na:\n  @echo ran\n"}, mentions=["gone.env"])
    fails("a file that can't be parsed", {"bad.env": "KEY='x\n", "justfile": "[dotenv(path='bad.env')]\na:\n  @echo ran\n"}, mentions=["bad.env"])
    prints("--no-dotenv", "unset\n", {**F, "justfile": f"[dotenv(path='.env')]\na:\n  {SHOW}\n"}, "--no-dotenv")
    prints("--no-dotenv with a missing file", "ran\n", missing, "--no-dotenv", "a")
    for attribute in ("dotenv", "dotenv()"):
        fails(f"[{attribute}] needs a path", {"justfile": f"[{attribute}]\na:\n  @echo ran\nb:\n  @echo b\n"}, "b", mentions=["dotenv", "path"])
    for attribute in ("dotenv(path)", "dotenv('.env')", "dotenv(path='.env', nope='x')"):
        fails(f"[{attribute}] is an error", {**F, "justfile": f"[{attribute}]\na:\n  @echo ran\n"})
    fails("a list isn't a path", {**F, "justfile": "set unstable\nset lists\n[dotenv(path=['.env', '.env'])]\na:\n  @echo ran\n"})

    # printing the justfile
    text = "[dotenv(path='.' + w + '.env')]\na w:\n    @echo {{ w }}\n"
    code, out, err, root = just({"justfile": text}, "--dump")
    check("--dump", code == 0 and out == text, (code, out, err))
    code, out, err, _ = again(root, "--dump", "--dump-format", "json")
    check("--dump --dump-format json", code == 0 and "dotenv" in json.dumps(json.loads(out)["recipes"]["a"]["attributes"]), (code, out, err))

    # a cached recipe runs again when a value changes
    code, out, err, root = just({**F, "justfile": "set unstable\n[cache]\n[script('sh')]\n[dotenv(path='.env')]\na:\n  echo $KEY\n"})
    check("a cached recipe", (code, out) == (0, "file\n"), (code, out, err))
    code, out, err, _ = again(root)
    check("a cached recipe with the same values", (code, out) == (0, ""), (code, out, err))
    (root / ".env").write_text("KEY=changed\n")
    code, out, err, _ = again(root)
    check("a cached recipe with a changed value", (code, out) == (0, "changed\n"), (code, out, err))

print(f"{passed} passed, {len(failures)} failed")
sys.exit(bool(failures))
