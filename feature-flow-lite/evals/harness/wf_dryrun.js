// Dry-run workflow.js with stub agents, in seconds and for free. Usage: node wf_dryrun.js <workflow.js> [scenario]
// Scenarios: happy criteria single parallel noworktree blockedfirst blockedfix blockedred revert buildfail stillopen steer
const fs = require('fs')
const src = fs.readFileSync(process.argv[2], 'utf8').replace(/^export const meta/m, 'const meta')
const scenario = process.argv[3] || 'happy'
const argsIn = scenario === 'criteria' ? { request: 'do x', mode: 'criteria' } : scenario === 'single' ? { request: 'do x', candidates: 1 } : scenario === 'parallel' ? { request: 'do x', candidates: 2 } : 'do x'

const SETUP = {
  plugin_root: '/p', git_dir: '/r/.git', project_file: { written: false, lines_added: [] }, existing_codebase: true, base_tree: 'BASE',
  goal: 'g', files: 'f', constraints: 'c', acceptance_criteria: '- a', unchanged_behaviors: ['u1'], approved_differences: '',
  targeted_check: 't', full_checks: ['test', 'lint'], quick_checks: ['lint'], run_it: 'r', project_checklist: 'pc', brief: 'b',
  checks_catalog: [{ title: 'Races', text: '## Races\n\nTrigger: x' }], triggered: ['Races', 'Nope'],
}
let checkN = 0
const res = (status = 'pass', findings = []) => ({ status, summary: 's', files_touched: ['a.test.js'], findings, checks: [], open_questions: 'none' })
const calls = []
async function agent(prompt, o = {}) {
  const l = o.label || ''
  calls.push(l)
  if (l === 'investigator') return { ...res(), conventions: ['conv'] }
  if (l === 'criteria') return SETUP
  if (l === 'parallel checkouts') return scenario === 'noworktree' ? { ok: false, dirs: [], error: 'boom' } : { ok: true, dirs: ['/t/a/build-1', '/t/b/build-2'], error: '' }
  if (l === 'implementor' && scenario === 'blockedfirst') return res('blocked')
  if (l === 'implementor fix 1' && (scenario === 'blockedfix' || scenario === 'blockedred')) return res('blocked')
  if (l.startsWith('ruling')) return { decided: false, ruling: '', acceptance_criteria: '', question: 'which?' }
  if (l.startsWith('implementor')) return res()
  if (l.startsWith('checks')) {
    checkN++
    const n = checkN + Number(process.env.CHK_SHIFT || 0)
    const fail = (scenario === 'revert' && n >= 3) || (scenario === 'buildfail' && n <= 2) || (scenario === 'blockedfirst' && checkN === 1) || (scenario === 'blockedred' && n === 3)
    return {
      results: [{ command: 'test', passed: !fail, failing_lines: fail ? 'x failed' : '', not_the_change: '' }],
      tree: fail ? 'BAD' : (l.includes('build-1') ? 'T1' : l.includes('build-2') ? 'T2' : 'T' + checkN), changed_lines: l.includes('build-1') ? 50 : 40,
      steer_text: scenario === 'steer' && n === 3 ? 'stop please' : '', steer_stop: scenario === 'steer' && n === 3,
    }
  }
  if (l.startsWith('reviewer, build')) return res('pass', l.endsWith('1') ? [{ tag: 'blocking', text: 'bug' }] : [])
  if (l.startsWith('apply build')) {
    const t = prompt.includes('build-2') ? 'T2' : 'T1'
    return { main_tree: t, build_tree: t, did: 'ok' }
  }
  if (l === 'triggered checks') return { titles: ['Races'] }
  if (l.startsWith('reviewer')) return res('pass', l === 'reviewer' || (scenario === 'stillopen' && l === 'reviewer round 2') ? [{ tag: 'blocking', text: 'r-bug' }] : [])
  if (l === 'base comparison') return res('pass', [{ tag: 'blocking', text: 'new-only sub-ms rounding' }, { tag: 'blocking', text: 'probe p. Base: 90s. Change: rejected' }, { tag: 'minor', text: 'eh' }])
  if (l === 'snapshot before simplifier') return { tree: 'PRE', did: 'ok' }
  if (l === 'simplifier') return res()
  if (l === 'final read') return { send_back: scenario === 'revert' ? [] : ['nit at x:1'], project_file_lines_added: [] }
  if (l.startsWith('revert') || l.startsWith('back to')) return { tree: prompt.match(/back to tree (\S+),/)[1], did: 'ok' }
  return 'done'
}
async function parallel(ts) { return Promise.all(ts.map(t => t().catch(e => { console.error('thunk', e); return null }))) }
const run = new Function('args', 'agent', 'parallel', 'phase', 'log', 'return (async()=>{' + src + '})()')
run(argsIn, agent, parallel, () => {}, m => console.log('  log:', m.slice(0, 150)))
  .then(r => { console.log('CALLS:', calls.join(' > ')); console.log('MINOR:', JSON.stringify(r.minor_findings || r.minor)); console.log('SUMMARY:', typeof r.run_summary, (r.run_summary||'').length, '| failing:', JSON.stringify(r.failing_checks), '| checks_passed', r.checks_passed); console.log('OUTCOME:', r.outcome, '| fix_rounds', r.fix_rounds, '| open', JSON.stringify(r.open_blocking), JSON.stringify(r.open_final_read)) })
  .catch(e => { console.error('ERROR', e); process.exit(1) })
