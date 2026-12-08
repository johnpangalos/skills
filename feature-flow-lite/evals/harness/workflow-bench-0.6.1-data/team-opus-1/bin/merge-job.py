#!/usr/bin/env python3
"""The team's merge job: the only writer of main. Takes queued requests in order, merges with
--no-ff, refuses on conflict, then gates main (format, lint, typecheck, touched families' unit and
browser tests, full browser suite). A failing gate undoes the merge, so main stays green.
Answers go to mr/<id>.res; everything is logged to audit/merge.log. Stops when STOP exists."""
import os, pathlib, re, subprocess, time
T = pathlib.Path('/tmp/ff-team-1'); MAIN = T / 'main'; MR = T / 'mr'; LOG = T / 'audit' / 'merge.log'
ENV = dict(os.environ, PLAYWRIGHT_BROWSERS_PATH=os.path.expanduser('~/.cache/ff-evals/pw-browsers'))
SLOT = str(T / 'bin' / 'slot')
def sh(cmd, **kw): return subprocess.run(cmd, shell=True, cwd=MAIN, env=ENV, capture_output=True, text=True, **kw)
def log(msg):
    with open(LOG, 'a') as f: f.write(time.strftime('%Y-%m-%dT%H:%M:%SZ ', time.gmtime()) + msg + '\n')
def gate():
    files = sh('git diff --name-only HEAD^1 HEAD').stdout.split()
    code = [f for f in files if re.search(r'\.(ts|tsx|js|mjs|json|css|html|md|yaml)$', f) and (MAIN / f).exists()]
    ts = [f for f in code if re.search(r'\.(ts|tsx|js|mjs)$', f)]
    fams = sorted({m.group(0) for f in files for m in [re.match(r'packages/react/src/[a-z0-9-]+/', f)] if m and m.group(0) != 'packages/react/src/internal/'}
                  | {f for f in files if re.match(r'packages/react/src/[^/]+\.test\.tsx?$', f)})
    steps = []
    if code: steps.append(('format', 'pnpm exec oxfmt --check ' + ' '.join(code)))
    if ts: steps.append(('lint', 'pnpm exec oxlint -c oxlint.config.ts --deny-warnings ' + ' '.join(ts)))
    steps.append(('typecheck', f'{SLOT} pnpm typecheck'))
    if fams: steps.append(('unit', f'{SLOT} pnpm vitest run --project unit --passWithNoTests ' + ' '.join(fams)))
    steps.append(('browser suite', f'{SLOT} pnpm test:browser'))
    done = []
    for name, cmd in steps:
        t = time.time(); r = sh(cmd); done.append(f'{name} {round(time.time()-t)}s')
        if r.returncode:
            return False, f'{name} failed:\n' + '\n'.join((r.stdout + r.stderr).strip().splitlines()[-30:]), done
    return True, '', done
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
            ok, why, done = gate()
            if ok:
                head = sh('git rev-parse --short HEAD').stdout.strip()
                out = f'MERGED as {head} on main; gate passed ({", ".join(done)}) in {round(time.time()-t0)}s'
                log(f'{rid} {agent} {sha[:9]} MERGED {head} ({", ".join(done)})')
            else:
                sh(f'git reset -q --hard {before}')
                out = f'REFUSED gate failed after merging, so main is unchanged ({", ".join(done)}).\n{why}'
                log(f'{rid} {agent} {sha[:9]} GATE-FAIL {done[-1]}')
        res.write_text(out + '\n')
    time.sleep(2)
log('merge job stopped')
