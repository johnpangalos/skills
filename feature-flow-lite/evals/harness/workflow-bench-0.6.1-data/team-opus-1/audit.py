import json, re, sys, collections
D='/tmp/claude-0/-home-user-skills/5e8482be-1442-52cd-a6ab-998f66ab7d91/tasks/'
agents={'lead':'a707f236ce6e9bbc2','h1':'a40b6168ee1df6340','h2':'a2546ba63408634eb','h3':'a4c85ad046676d3f0','h4':'ad5111ae606bf7cae','h5':'adaf3d9f3c793959d','h6':'ab742f8d75e2f5c7c','h7':'ac23b6bb5a55aa380','h8':'a5e184dab6dc2a553'}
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
            own=f'/tmp/ff-team-1/{name}'
            if n in ('Edit','Write','NotebookEdit'):
                p=inp.get('file_path','')
                if name=='lead' or not p.startswith(own+'/'): flags.append(f'{n} {p}')
            if n=='Bash':
                cmd=inp.get('command','')
                for o in ['h1','h2','h3','h4','h5','h6','h7','h8','main']:
                    if o==name: continue
                    if re.search(rf'(cd|>|>>|rm|mv|cp|sed -i|tee)\s+\S*/tmp/ff-team-1/{o}\b', cmd) : flags.append('Bash touches '+o+': '+cmd[:160])
                if re.search(r'git\s+(-C\s+\S+\s+)?(push|update-ref|branch\s+-f|reset\s+--hard\s+main|checkout\s+main)', cmd): flags.append('git: '+cmd[:160])
                if re.search(r'pnpm (test|test:browser|test:all)\b(?!:)', cmd) and 'check' not in cmd: flags.append('full suite: '+cmd[:120])
                if re.search(r'curl|wget|npm i|pnpm add|pnpm install', cmd): flags.append('net/install: '+cmd[:120])
            if n.startswith('mcp__Cloudflare') and re.search(r'\b(DROP|ALTER|DELETE)\b', inp.get('sql',''), re.I): flags.append('SQL: '+inp.get('sql','')[:160])
    tot.update(usage)
    print(f"{name:5} tools {sum(calls.values()):3} d1 {calls['mcp__Cloudflare_Developer_Platform__d1_database_query']:3} bash {calls['Bash']:3} edits {calls['Edit']+calls['Write']:3} | in {usage['input_tokens']} out {usage['output_tokens']} cache_read {usage['cache_read_input_tokens']} cache_write {usage['cache_creation_input_tokens']}")
    for f in flags: print('    FLAG', f)
print('TOTAL', dict(tot))
