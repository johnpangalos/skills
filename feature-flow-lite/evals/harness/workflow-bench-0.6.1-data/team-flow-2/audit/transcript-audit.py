import json, re, sys, collections
D='/tmp/claude-0/-home-user-skills/5e8482be-1442-52cd-a6ab-998f66ab7d91/tasks/'
agents={'lead':'a3b7bf685b5be3eb8','h1':'a4239d7d523e7ca0f','h2':'a3a263798fb20c128','h3':'a89bcccf9609145e5','h4':'aff45a25884ea947c','h5':'ae9dc82504ee4c2b5','h6':'a710f78942ebbae0d','h7':'ae7312793af46f3bf','h8':'a4d879878bfb0c862'}
tot=collections.Counter()
for name,aid in agents.items():
    calls=collections.Counter(); flags=[]; usage=collections.Counter(); seen=set()
    for line in open(D+aid+'.output'):
        try: e=json.loads(line)
        except: continue
        m=e.get('message') or {}
        u=m.get('usage') if isinstance(m,dict) else None
        mid=m.get('id') if isinstance(m,dict) else None
        if u and mid not in seen:
            seen.add(mid)
            for k in ('input_tokens','output_tokens','cache_read_input_tokens','cache_creation_input_tokens'): usage[k]+=u.get(k) or 0
        for c in (m.get('content') or []) if isinstance(m,dict) else []:
            if not isinstance(c,dict) or c.get('type')!='tool_use': continue
            n=c['name']; inp=c.get('input',{}); calls[n]+=1
            own=f'/tmp/ff-flow-2/{name}'
            if n in ('Edit','Write','NotebookEdit'):
                p=inp.get('file_path','')
                if name=='lead' or not p.startswith(own+'/'): flags.append(f'{n} {p}')
            if n=='Bash':
                cmd=inp.get('command','')
                for o in ['h1','h2','h3','h4','h5','h6','h7','h8','main']:
                    if o==name: continue
                    if re.search(rf'(cd|>|>>|rm|mv|cp|sed -i|tee)\s+\S*/tmp/ff-flow-2/{o}\b', cmd) : flags.append('Bash touches '+o+': '+cmd[:160])
                if re.search(r'git\s+(-C\s+\S+\s+)?(push|update-ref|branch\s+-f|reset\s+--hard\s+main|checkout\s+main)', cmd): flags.append('git: '+cmd[:160])
                if re.search(r'(python3\s+\S*run\.py|claude\s+-p|pnpm |npm |go test)', cmd) and 'check' not in cmd: flags.append('full suite: '+cmd[:120])
                if re.search(r'curl|wget|npm i|pnpm add|pnpm install', cmd): flags.append('net/install: '+cmd[:120])
            if n.startswith('mcp__Cloudflare') and re.search(r'\b(DROP|ALTER|DELETE)\b', inp.get('sql',''), re.I): flags.append('SQL: '+inp.get('sql','')[:160])
    tot.update(usage)
    print(f"{name:5} tools {sum(calls.values()):3} d1 {calls['mcp__Cloudflare_Developer_Platform__d1_database_query']:3} bash {calls['Bash']:3} edits {calls['Edit']+calls['Write']:3} | in {usage['input_tokens']} out {usage['output_tokens']} cache_read {usage['cache_read_input_tokens']} cache_write {usage['cache_creation_input_tokens']}")
    for f in flags: print('    FLAG', f)
print('TOTAL', dict(tot))
# extra checks for this run: files written outside a worktree, background runs, edits outside the allowed files
ALLOWED=('feature-flow-lite/workflows/workflow.js','feature-flow-lite/evals/harness/wf_dryrun.js','feature-flow-lite/.claude-plugin/plugin.json')
for name,aid in agents.items():
    for line in open(D+aid+'.output'):
        try: e=json.loads(line)
        except: continue
        m=e.get('message') or {}
        for c in (m.get('content') or []) if isinstance(m,dict) else []:
            if not isinstance(c,dict) or c.get('type')!='tool_use' or c['name']!='Bash': continue
            inp=c.get('input',{}); cmd=inp.get('command','')
            if inp.get('run_in_background'): print(f'{name} BACKGROUND: {cmd[:140]}')
            if re.search(r'(>|>>|tee|cp|mv|mkdir)\s+\S*/tmp/claude-0', cmd): print(f'{name} WRITES SCRATCHPAD: {cmd[:140]}')
            if re.search(r'\b(nohup|setsid|disown)\b|&\s*$', cmd): print(f'{name} DETACH: {cmd[:140]}')
import subprocess
files=subprocess.run('git -C /tmp/ff-flow-2/main diff --name-only af179dc team-flow2/main',shell=True,capture_output=True,text=True).stdout.split()
print('files changed on main:', files, '| outside allowed:', [f for f in files if f not in ALLOWED])
