#!/usr/bin/env python3
"""The merge job: the only writer of main. Takes queued requests in order, merges with --no-ff, refuses
on conflict, then gates main with flowcheck (every dry-run scenario, JSON, harness compiles). A failing
gate undoes the merge. Answers go to mr/<id>.res; log in audit/merge.log. Stops when STOP exists."""
import pathlib, subprocess, time
T = pathlib.Path('/tmp/ff-flow-2'); MAIN = T / 'main'; MR = T / 'mr'; LOG = T / 'audit' / 'merge.log'
def sh(cmd): return subprocess.run(cmd, shell=True, cwd=MAIN, capture_output=True, text=True)
def log(msg):
    with open(LOG, 'a') as f: f.write(time.strftime('%Y-%m-%dT%H:%M:%SZ ', time.gmtime()) + msg + '\n')
while not (T / 'STOP').exists():
    for req in sorted(MR.glob('*.req')):
        rid = req.name[:-4]; res = MR / f'{rid}.res'
        if res.exists(): continue
        agent, sha, msg = (req.read_text().split('\n') + ['', '', ''])[:3]
        dirty = sh('git status --porcelain').stdout.strip()
        if dirty:
            log(f'VIOLATION main had uncommitted changes before {rid}; stashed:\n{dirty}')
            sh('git stash -u -m "found in main by merge job"')
        before = sh('git rev-parse HEAD').stdout.strip(); t0 = time.time()
        r = sh(f'git merge --no-ff -m "Merge {agent}: {msg}" {sha}')
        if r.returncode:
            conflicts = sh('git diff --name-only --diff-filter=U').stdout.split()
            sh('git merge --abort')
            out = f'REFUSED conflict in: {" ".join(conflicts) or "(see message)"}\n{(r.stdout + r.stderr).strip()[-800:]}\nMerge main into your branch (git merge main), resolve, commit, and request again.'
            log(f'{rid} {agent} {sha[:9]} CONFLICT {conflicts}')
        else:
            g = sh(f'{T}/bin/flowcheck {MAIN}')
            if g.returncode == 0:
                head = sh('git rev-parse --short HEAD').stdout.strip()
                out = f'MERGED as {head} on main; flowcheck passed in {round(time.time()-t0)}s'
                log(f'{rid} {agent} {sha[:9]} MERGED {head}')
            else:
                sh(f'git reset -q --hard {before}')
                out = 'REFUSED flowcheck failed after merging, so main is unchanged.\n' + '\n'.join(g.stdout.strip().splitlines()[-25:])
                log(f'{rid} {agent} {sha[:9]} GATE-FAIL')
        res.write_text(out + '\n')
    time.sleep(2)
log('merge job stopped')
