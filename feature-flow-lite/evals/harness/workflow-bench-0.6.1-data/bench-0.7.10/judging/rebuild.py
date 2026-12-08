"""Rebuild judged builds from saved diff.patch files into a batch prepare_blind.py can read.
usage: rebuild.py BATCH_DIR WS_DIR LIST.json   (LIST: [[scenario, arm, rep, run_dir], ...])"""
import json, pathlib, shutil, subprocess, sys
D = pathlib.Path('/home/user/skills/feature-flow-lite/evals/harness')
REPOS = {'chi-etag': ('https://github.com/go-chi/chi.git', '167e1e3bd0'),
         'comp0-autofocus': ('https://github.com/mewhhaha/comp0', 'e83933308cfe9c4fc7d2d144cd0d6167bdb05ccf')}
batch, wsroot, lst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), json.load(open(sys.argv[3]))
def sh(c, cwd): return subprocess.run(c, shell=True, cwd=cwd, capture_output=True, text=True)
for scn, (url, commit) in REPOS.items():
    base = wsroot / f'base-{scn}'
    if not (base / '.git').exists():
        base.mkdir(parents=True, exist_ok=True)
        r = sh(f'FIXTURES={D}/fixtures bash {D}/fixtures/setup_repo.sh {url} {commit}', base)
        print('base', scn, r.returncode, r.stderr[-300:])
for scn, arm, rep, run_dir in lst:
    rd = (D / 'workflow-bench-0.6.1-data' / run_dir) if not run_dir.startswith('/') else pathlib.Path(run_dir)
    ws = wsroot / f'{scn}-{arm}-{rep}'
    shutil.rmtree(ws, ignore_errors=True)
    sh(f'git clone -q {wsroot}/base-{scn} {ws} && git -C {ws} remote remove origin && git -C {ws} checkout -q -B main', wsroot)
    r = sh(f'git apply --whitespace=nowarn {rd}/diff.patch', ws)
    out = batch / scn / arm / f'rep-{rep}'
    out.mkdir(parents=True, exist_ok=True)
    shutil.copy(rd / 'grading.json', out / 'grading.json')
    (out / 'meta.json').write_text(json.dumps({'scenario': scn, 'arm': arm, 'rep': rep, 'workspace': str(ws), 'source': str(rd)}, indent=1))
    st = sh('git status --short | wc -l', ws).stdout.strip()
    print(scn, arm, rep, 'apply', r.returncode, r.stderr[:200].strip(), 'changed files', st)
