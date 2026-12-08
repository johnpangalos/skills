import json, os, pathlib, sys
sys.path.insert(0, '/home/user/skills/feature-flow-lite/evals/harness'); os.chdir('/home/user/skills/feature-flow-lite/evals/harness')
import grade
ws = pathlib.Path(sys.argv[1])
sc = [s for s in json.load(open('scenarios.json'))['scenarios'] if s['id'] == 'comp0-autofocus'][0]
os.environ['PLAYWRIGHT_BROWSERS_PATH'] = os.path.expanduser('~/.cache/ff-evals/pw-browsers')
out = []
for c in sc['checks']:
    ok, ev = grade.run_command(c, ws, sc.get('hidden', sc['id']))
    out.append({'name': c['name'], 'passed': ok, 'evidence': str(ev)[-400:]})
    print(('PASS ' if ok else 'FAIL ') + c['name'], flush=True)
json.dump(out, open(sys.argv[2], 'w'), indent=1)
