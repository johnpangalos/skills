// Dry-run workflow.js with stub agents, in seconds and for free. Usage: node wf_dryrun.js <workflow.js> [scenario]
// Scenarios: happy criteria single parallel noworktree blockedfirst blockedfix blockedred blockedclean blockednoop revert buildfail stillopen steer ruled pfwritten setaside tiebreak noedit emptyresume nobase nobaserevert r2fail probes lintrepair nobaselint readclean
const fs = require('fs')
const src = fs.readFileSync(process.argv[2], 'utf8').replace(/^export const meta/m, 'const meta')
const scenario = process.argv[3] || 'happy'
// The workflow's one layout switch: the final read alongside the first review (true) or alongside the second (false, 0.7.8's layout).
const R1 = /const FINAL_READ_IN_ROUND_1 = true\b/.test(src)
const argsIn = scenario === 'criteria' ? { request: 'do x', mode: 'criteria' } : scenario === 'single' ? { request: 'do x', candidates: 1 } : scenario === 'parallel' || scenario === 'noworktree' ? { request: 'do x', candidates: 2 } : 'do x'

const SETUP = {
  plugin_root: '/p', git_dir: '/r/.git', project_file: { written: false, lines_added: [] }, existing_codebase: true, base_tree: 'BASE',
  goal: 'g', files: 'f', constraints: 'c', acceptance_criteria: '- a', unchanged_behaviors: ['u1'], approved_differences: '',
  targeted_check: 't', full_checks: ['test', 'lint'], quick_checks: ['lint'], run_it: 'r', project_checklist: 'pc', brief: 'b',
  triggered: ['Races', 'Nope'],
}
let checkN = 0
// The review clears the build, and the final read's fix round blocks.
const CLEAN = scenario === 'blockedclean' || scenario === 'blockednoop'
const res = (status = 'pass', findings = []) => ({ status, summary: 's', files_touched: ['a.test.js'], findings, checks: [], open_questions: 'none' })
const calls = []
async function agent(prompt, o = {}) {
  const l = o.label || ''
  calls.push(l)
  // Every implementor call (first build, parallel builds, fix rounds, after a ruling) carries the proportion line; reviewers don't.
  if (l.startsWith('implementor') && prompt.includes('dup-remark')) throw new Error(`${l} was sent a final-read remark`)
  if (l.startsWith('implementor') && !prompt.includes('PROPORTION:')) throw new Error(`${l} lacks the PROPORTION line`)
  if (l.startsWith('reviewer') && prompt.includes('PROPORTION:')) throw new Error(`${l} got the implementor's PROPORTION line`)
  // Only the first build's implementor calls (not fix rounds, not resumes after a ruling) may stop for a ruling when no route meets every line.
  const firstBuildCall = l === 'implementor' || /^implementor \d+ of \d+$/.test(l)
  if (firstBuildCall && !prompt.includes('stop with status blocked')) throw new Error(`${l} lacks the no-route line`)
  if (!firstBuildCall && prompt.includes('stop with status blocked')) throw new Error(`${l} got the first build's no-route line`)
  if (l === 'implementor' && !prompt.includes('## Races')) throw new Error('implementor lacks the triggered check copied by the catalog runner')
  if (l === 'simplifier' && !prompt.includes('Tests count too')) throw new Error('simplifier lacks the tests line')
  // Every implementor call gets the request and the ranking, so it settles a criteria-step line against the request itself; reviewers don't.
  if (l.startsWith('implementor') && !(prompt.includes('RANKING:') && prompt.includes('REQUEST:'))) throw new Error(`${l} lacks the RANKING line or the request`)
  if (l.startsWith('reviewer') && prompt.includes('RANKING:')) throw new Error(`${l} got the implementor's RANKING line`)
  // Fix rounds (and their resumes) are told the change is already there; the first build isn't.
  if (l.startsWith('implementor') && /^implementor fix \d+/.test(l) !== prompt.includes('FIX ROUND:')) throw new Error(`${l}: FIX ROUND line wrong`)
  if ((l.startsWith('implementor') || l.startsWith('reviewer') || l.startsWith('ruling')) && /^implementor fix \d+/.test(l) !== prompt.includes('formatter on the files you touched (only those)')) throw new Error(`${l}: fix-round quick-check line wrong`)
  if (l.startsWith('implementor') && !/^implementor fix \d+/.test(l) && prompt.includes('Add a lint-disable comment only')) throw new Error(`${l}: lint-disable line outside a fix round`)
  // A fix round may edit a test a reviewer named where the finding asks; it must not weaken or delete it.
  if (/^implementor fix \d+$/.test(l) && !firstFixFromChecks(prompt) && !prompt.includes("Don't weaken or delete a test a reviewer named")) throw new Error(`${l} lacks the named-test line`)
  if (prompt.includes('or a test the reviewer named') || prompt.includes('or a test a reviewer named')) throw new Error(`${l} still forbids editing a named test`)
  // A ruling in the last fix round (nothing reviews after it) prefers the smallest route; earlier ones don't get that line.
  if (l.startsWith('ruling') && (o.phase === 'Final read') !== prompt.includes('This is the last fix round')) throw new Error(`${l} in phase ${o.phase}: last-round line wrong`)
  // Implementors read all failures from one run before re-running; reviewers don't get the line.
  if (l.startsWith('implementor') !== (prompt.includes("don't re-run only to see why") && prompt.includes('short per-test timeout')) && (l.startsWith('implementor') || l.startsWith('reviewer'))) throw new Error(`${l}: one-run-failures line wrong`)
  // Lines an implementor set aside reach every later reviewer.
  if (scenario === 'setaside' && l.startsWith('reviewer') && !prompt.includes('LINES THE IMPLEMENTOR SET ASIDE')) throw new Error(`${l} lacks the set-aside lines`)
  if (l === 'investigator') return { ...res(), conventions: ['conv'] }
  // The criteria step writes no separate brief: FILES carries what later steps need, and the rulings and the final read get it.
  if (l === 'criteria' && /\bbrief\b/i.test(prompt)) throw new Error('the criteria step is still asked for a brief')
  if ((l.startsWith('ruling') || l === 'final read') && !(prompt.includes('FILES: (') && prompt.includes('CONSTRAINTS'))) throw new Error(`${l} lacks FILES or CONSTRAINTS`)
  // The check repair runs at low effort; every other implementor call keeps the role's medium.
  if (l.startsWith('implementor') && (o.effort === 'low') !== (l === 'implementor check repair')) throw new Error(`${l} at effort ${o.effort}`)
  // The repair formats only the files the failing check names, with the project's own formatter: never the whole repo.
  if (l === 'implementor check repair' && !(prompt.includes("the project's own") && prompt.includes('never on the whole repo'))) throw new Error('check repair may format beyond the change')
  if (l === 'final read' && !prompt.includes('Read the diff once')) throw new Error('final read lacks the read-once line')
  if (l.startsWith('implementor') && !prompt.includes('Tests go where the request')) throw new Error(`${l} lacks the test placement line`)
  if (l === 'criteria' && /checks_catalog|copied exactly/.test(prompt)) throw new Error('the criteria step is asked to copy references/checks.md (the catalog runner does)')
  if (l === 'checks catalog') return { plugin_root: '/p', sections: [{ title: 'Races', text: '## Races\n\nTrigger: x' }] }
  // A criteria-step constraint against the step's own criterion (0.7.8 ruling 3): the implementor narrows the constraint and goes on.
  if (l === 'criteria' && scenario === 'tiebreak') return { ...SETUP, constraints: 'Server output must not change for any input.', acceptance_criteria: '- The content root itself takes focus when it has the attribute.' }
  if (l.startsWith('implementor') && !prompt.includes('Within rank 3, an ACCEPTANCE CRITERIA line')) throw new Error(`${l} lacks the rank-3 tie-break`)
  if (l === 'implementor' && scenario === 'tiebreak') return { ...res(), set_aside: ['Server output must not change for any input. | gave way to: - The content root itself takes focus when it has the attribute. | why: narrowed to inputs without the attribute'] }
  if (l === 'criteria' && scenario === 'setaside') return { ...SETUP, acceptance_criteria: '- criteria line a' }
  if (l === 'criteria') return scenario === 'pfwritten' ? { ...SETUP, project_file: { written: true, lines_added: ['Kind: k'] } } : SETUP
  // The base checkout (made alongside the first implementor); without it the review steps run one after another.
  const NOBASE = scenario.startsWith('nobase')
  if (l === 'base checkout' && !(prompt.includes('never from the network') && prompt.includes('du -sh'))) throw new Error('base checkout may install from the network or reports no size')
  if (l === 'base checkout') return NOBASE ? { ok: false, path: '', size: '', error: 'no offline cache' } : { ok: true, path: '/t/base', size: '1.2G', error: '' }
  // Made, and not yet removed by an earlier call (it goes alongside the last fix round).
  const baseMade = calls.includes('base checkout') && !NOBASE && !calls.slice(0, -1).includes('remove base checkout')
  // With a base checkout nobody takes the change out of the main checkout: agents running alongside each other rely on it.
  if (baseMade && (l === 'base comparison' || l.startsWith('reviewer') || l.startsWith('checks')) && prompt.includes('git apply -R')) throw new Error(`${l} takes the change out of the shared checkout`)
  if (baseMade && (l === 'base comparison' || l === 'reviewer' || l.startsWith('reviewer round')) && !prompt.includes('/t/base')) throw new Error(`${l} is not told about the base checkout`)
  // Whatever an agent copies into the base checkout (a probe, or a new test run against the old code) leaves with it: the base comparison
  // that runs there at the same time must see the base tree as it was.
  if (baseMade && (l === 'reviewer' || l.startsWith('reviewer round')) && !prompt.includes('delete every file you added there')) throw new Error(`${l} is not told to leave the base checkout as it was`)
  if (!baseMade && l === 'base comparison' && !prompt.includes('git apply -R')) throw new Error('base comparison without a base checkout lacks the base-tree route')
  if (baseMade && l.startsWith('checks') && !prompt.includes('zz_*')) throw new Error(`${l} runs beside reviewers but isn't told their zz_* probe files aren't the change`)
  if (l === 'snapshot after simplifier') return { tree: 'T' + (checkN + 1), did: 'ok' }
  if (l === 'snapshot for review round' && !prompt.includes('clean -fdq')) throw new Error('the base checkout is not put back before review round 2')
  if (l === 'snapshot for review round') return { tree: 'T' + (checkN + 1), did: 'ok' }
  if (l === 'remove base checkout') { if (!prompt.includes('/t/base')) throw new Error('removes the wrong checkout'); return 'done' }
  if (l === 'parallel checkouts') return scenario === 'noworktree' ? { ok: false, dirs: [], error: 'boom' } : { ok: true, dirs: ['/t/a/build-1', '/t/b/build-2'], error: '' }
  if (l === 'implementor' && (scenario === 'blockedfirst' || scenario === 'noedit' || scenario === 'emptyresume')) return res('blocked')
  if (l === 'implementor' && scenario === 'setaside') return { ...res(), set_aside: ['- criteria line a | gave way to: do x | why: w', 'Reviewer fix direction: do y | gave way to: c | why: w', 'The full suites were not re-run.'] }
  if (l === 'implementor fix 1' && (scenario === 'blockedfix' || scenario === 'blockedred' || CLEAN)) return res('blocked')
  if (l.startsWith('ruling') && scenario === 'ruled') {
    // The ruling sees the constraints and what the implementor was sent, and may lift a constraint.
    if (!prompt.includes('CONSTRAINTS:\nc') || !prompt.includes('r-bug')) throw new Error('ruling prompt lacks the constraints or the findings sent')
    // A ruling that rewrites no criterion returns them empty; the current list stays.
    return { decided: true, ruling: 'take route R', acceptance_criteria: '', constraints: 'c-lifted', question: '' }
  }
  if (l.startsWith('ruling') && (scenario === 'noedit' || scenario === 'emptyresume')) {
    return { decided: true, ruling: 'take route R', edits_needed: scenario === 'emptyresume', acceptance_criteria: '- a', constraints: 'c-lifted', question: '' }
  }
  if (l.startsWith('ruling')) return { decided: false, ruling: '', acceptance_criteria: '', constraints: '', question: 'which?' }
  if (l === 'implementor fix 1' && scenario === 'ruled') return res('blocked')
  if (l.endsWith('after ruling') && !(prompt.includes('CONSTRAINTS: c-lifted') && prompt.includes('take route R'))) throw new Error('resumed implementor lacks the ruling or its constraints')
  if (l.endsWith('after ruling') && !prompt.includes('ACCEPTANCE CRITERIA:\n- a')) throw new Error('resumed implementor lost the criteria an empty ruling list should keep')
  if (l === 'implementor after ruling' && scenario === 'noedit') {
    // The ruling kept the tree as it was: the resume is told to check and return at once.
    if (!prompt.includes('change nothing and return status pass at once')) throw new Error('no-edit resume lacks the return-at-once line')
    return { ...res(), files_touched: [] }
  }
  if (l === 'implementor after ruling' && scenario === 'emptyresume') return { ...res(), files_touched: ['none'] }
  if (l.startsWith('implementor')) return res()
  if (l.startsWith('checks')) {
    checkN++
    const n = checkN + Number(process.env.CHK_SHIFT || 0)
    const fail = (scenario === 'revert' && n >= 2) || (scenario === 'buildfail' && n <= 2) || (scenario === 'blockedfirst' && checkN === 1) || (scenario === 'blockedred' && n === 2) || (scenario === 'nobaserevert' && n >= 2) || (scenario === 'r2fail' && n === 2)
    return {
      results: (scenario === 'lintrepair' && checkN === 3) || (scenario === 'nobaselint' && (checkN === 2 || checkN === 3))
        ? [{ command: 'test', passed: true, failing_lines: '', not_the_change: '' }, { command: 'lint', passed: false, failing_lines: 'warning: unused x', not_the_change: '' }]
        : [{ command: 'test', passed: !fail, failing_lines: fail ? 'x failed' : '', not_the_change: '' }],
      tree: fail ? 'BAD' : (l.includes('build-1') ? 'T1' : l.includes('build-2') ? 'T2' : 'T' + checkN), changed_lines: l.includes('build-1') ? 50 : 40,
      steer_text: scenario === 'steer' && n === 2 ? 'stop please' : '', steer_stop: scenario === 'steer' && n === 2,
      probes_in_the_way: scenario === 'probes' && (checkN === 1 || checkN === 3),
    }
  }
  if (l.startsWith('reviewer, build')) return res('pass', l.endsWith('1') ? [{ tag: 'blocking', text: 'bug' }] : [])
  if (l.startsWith('apply build')) {
    const t = prompt.includes('build-2') ? 'T2' : 'T1'
    return { main_tree: t, build_tree: t, did: 'ok' }
  }
  if (l === 'triggered checks') return { titles: ['Races'] }
  if (l.startsWith('reviewer')) return res('pass', (l === 'reviewer' && !CLEAN) || ((scenario === 'stillopen' || scenario === 'lintrepair') && l === 'reviewer round 2') ? [{ tag: 'blocking', text: 'r-bug' }] : [])
  if (l === 'base comparison') return CLEAN ? res('pass', [{ tag: 'minor', text: 'eh' }]) : res('pass', [{ tag: 'blocking', text: 'new-only sub-ms rounding' }, { tag: 'blocking', text: 'probe p. Base: 90s. Change: rejected' }, { tag: 'minor', text: 'eh' }])
  if (l === 'snapshot before simplifier') return { tree: 'PRE', did: 'ok' }
  if (l === 'snapshot after blocked') return { tree: scenario === 'blockednoop' ? 'T1' : scenario === 'blockedfirst' ? 'BASE' : 'TB', did: 'ok' }
  if (l === 'simplifier') return res()
  if (l === 'project file lines') {
    if (scenario !== 'pfwritten' || !prompt.includes('Checks: run z')) throw new Error('project file lines written for a file the run did not write, or without the lines')
    return 'done'
  }
  if (l === 'final read') {
    // An existing FEATURE_FLOW.md is the user's: the final read suggests lines; only a file this run wrote gets them written.
    // It never writes the file itself, and reads the change by tree hash, never the live working tree.
    const told = scenario === 'pfwritten' ? 'This run wrote the file' : "the user's and an edit would land in the change"
    if (!prompt.includes(told) || !prompt.includes('Do not edit it')) throw new Error(`final read prompt lacks "${told}" or "Do not edit it"`)
    if (prompt.includes('GIT_INDEX_FILE') || !prompt.includes('git show T')) throw new Error('final read prompt reads the live tree, not a pinned tree')
    // Alongside reviewer round 2 it skips what fix round 1 was sent (that reviewer re-checks it).
    if (calls[calls.length - 2] === 'reviewer round 2' && !prompt.includes('SENT TO FIX ROUND 1')) throw new Error('concurrent final read lacks the round-1 list')
    // It sends back only what would block the merge; the rest are remarks for the summary, never sent to a fix round.
    if (!prompt.includes('only what that maintainer would block the merge on') || !prompt.includes('under remarks')) throw new Error('final read lacks the send-back bar')
    return { send_back: scenario === 'revert' || scenario === 'readclean' ? [] : ['nit at x:1'], remarks: ['dup-remark'], project_file_lines_added: ['Checks: run z'] }
  }
  if (l.startsWith('revert') || l.startsWith('back to')) return { tree: prompt.match(/back to tree (\S+),/)[1], did: 'ok' }
  return 'done'
}
// A fix round sent only failing checks (no review findings) need not carry the named-test line.
function firstFixFromChecks(prompt) { return prompt.includes('FAILING CHECKS:') && !prompt.includes('BLOCKING FINDINGS') }
async function parallel(ts) { return Promise.all(ts.map(t => t().catch(e => { console.error('thunk', e); return null }))) }
// What each scenario must do, so a path that stops being reached fails flowcheck instead of passing quietly
// (0.7.7's one-check-run cut had left revert, steer and blockedred off their paths). outcome: the result's
// outcome starts with it; calls: labels that must appear, in order; never: labels that must not appear;
// before: [a, b] pairs, b's first call comes after a's; result: fields of the result that must equal these values; has / lacks: fields that must be (non-empty) / absent or empty.
// A scenario not listed here is only run. When you change a path on purpose, update its line here.
const EXPECT = {
  // With a base checkout: the reviewer, base comparison and final read all run alongside checks 1 on one snapshot, fix round 1 gets every
  // finding, and checks 2 run alongside review round 2; a clean round 2 ends the run after one fix round.
  happy: { outcome: 'done', noted: 'Final read remark (not sent back): dup-remark', result: { mergeable: true, fix_rounds: 1 }, has: ['project_file_suggested'], calls: ['implementor', 'base checkout', 'simplifier', 'triggered checks', 'snapshot after simplifier', 'checks 1', 'reviewer', 'base comparison', 'final read', 'implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'checks 2', 'remove base checkout'], never: ['project file lines', 'implementor fix 2'] },
  // Without one (it couldn't be made) the review steps run one after another, as in 0.7.8.
  nobase: { outcome: 'done', result: { mergeable: true }, calls: ['implementor', 'base checkout', 'simplifier', 'checks 1', 'reviewer', 'base comparison', 'implementor fix 1', 'checks 2', 'reviewer round 2', 'final read', 'implementor fix 2'], never: ['snapshot for review round', 'remove base checkout'] },
  nobaserevert: { calls: ['implementor fix 1', 'checks 2', 'implementor fix 2', 'checks 3', 'back to last passing tree', 'final read'] },
  // The overlapped round's checks fail while its review passes: the failures go to the last fix round with the final read's findings.
  // A reviewer's probe kept part of a check run from running: the checks run again once the reviewers are done (rounds 1 and 2).
  probes: { outcome: 'done', result: { mergeable: true, fix_rounds: 1 }, calls: ['checks 1', 'reviewer', 'base comparison', 'checks 2', 'implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'checks 3', 'checks 4'] },
  // Only a quick check (lint) fails after the last round: one narrow repair outside the round count, not back-to-green.
  lintrepair: { outcome: 'done', result: { mergeable: true, fix_rounds: 2 }, calls: ['implementor fix 2', 'checks 3', 'implementor check repair', 'checks 4'], never: ['back to last passing tree'] },
  // The serial path (no base checkout): fix 1 and fix 2 leave only a quick check failing; the repair runs before back-to-green.
  nobaselint: { calls: ['implementor fix 1', 'checks 2', 'implementor fix 2', 'checks 3', 'implementor check repair', 'checks 4', 'reviewer round 3', 'final read'], never: ['back to last passing tree'] },
  r2fail: { outcome: 'done', result: { mergeable: true }, calls: ['implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'checks 2', 'implementor fix 2', 'checks 3'], never: ['back to last passing tree'] },
  criteria: { outcome: 'criteria ready', calls: ['criteria', 'checks catalog'], never: ['investigator', 'implementor'] },
  parallel: { outcome: 'done', calls: ['parallel checkouts', 'implementor 1 of 2', 'reviewer, build 1', 'apply build 2', 'remove checkouts'] },
  noworktree: { outcome: 'done', calls: ['parallel checkouts', 'implementor', 'simplifier'] },
  // A blocked end hands over only the last clean tree (checks passed, review left nothing blocking) or the base tree.
  blockedfirst: { outcome: 'blocked', calls: ['implementor', 'ruling 1', 'snapshot after blocked'], never: ['simplifier', 'reviewer', 'checks 1', 'back to base tree'], result: { mergeable: false }, lacks: ['rejected_change'] },
  blockedfix: { outcome: 'blocked', calls: ['implementor fix 1', 'ruling 1', 'snapshot after blocked', 'back to base tree'], never: ['checks 2'], result: { mergeable: false }, has: ['rejected_change'] },
  blockedred: { outcome: 'blocked', calls: ['implementor fix 1', 'ruling 1', 'snapshot after blocked', 'back to base tree'], never: ['checks 2'], has: ['rejected_change'] },
  blockedclean: { outcome: 'blocked', calls: ['reviewer', 'final read', 'implementor fix 1', 'ruling 1', 'snapshot after blocked', 'back to last clean tree'], never: ['back to base tree'], result: { mergeable: false, checks_passed: true }, has: ['rejected_change', 'open_final_read'] },
  blockednoop: { outcome: 'blocked', calls: ['final read', 'implementor fix 1', 'snapshot after blocked'], never: ['back to last clean tree', 'back to base tree'], result: { checks_passed: true }, lacks: ['rejected_change'] },
  // The overlapped round's checks fail and the last fix round doesn't fix them: back to the tree before fix round 1, its findings open again.
  revert: { outcome: 'open findings', result: { mergeable: false, checks_passed: true }, has: ['open_blocking'], calls: ['final read', 'implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'checks 2', 'implementor fix 2', 'checks 3', 'back to last passing tree'] },
  // The first review runs alongside checks 1 and is set aside when they fail; it runs again once they pass.
  buildfail: { calls: ['simplifier', 'checks 1', 'reviewer', 'base comparison', 'revert simplifier', 'checks 2', 'implementor fix 1', 'checks 3', 'reviewer', 'base comparison', 'final read'] },
  // Review round 2 still blocks: the last fix round, unreviewed, then the checks.
  stillopen: { outcome: 'done', result: { fix_rounds: 2 }, calls: ['final read', 'implementor fix 1', 'reviewer round 2', 'implementor fix 2', 'remove base checkout', 'checks 3'] },
  steer: { outcome: 'stopped by the user', never: ['implementor fix 2'] },
  pfwritten: { outcome: 'done', lacks: ['project_file_suggested'], calls: ['final read', 'project file lines', 'implementor fix 1', 'checks 2'] },
  // An implementor that sets a criteria-step line aside under RANKING doesn't stop for a ruling; the line reaches the reviewers and the report.
  // A set_aside entry that is not a criteria or constraint line (a finding) is kept apart as declined, not passed on as set aside.
  tiebreak: { outcome: 'done', has: ['set_aside'], lacks: ['declined_findings'], calls: ['implementor', 'simplifier', 'reviewer'], never: ['ruling 1', 'implementor after ruling'] },
  setaside: { outcome: 'done', has: ['set_aside', 'declined_findings'], calls: ['implementor', 'simplifier', 'reviewer'], never: ['ruling 1'] },
  // A ruling that needs no edit: the resume checks and returns; no second ask for an empty files_touched.
  noedit: { outcome: 'done', calls: ['implementor', 'ruling 1', 'implementor after ruling', 'simplifier'], never: ['implementor after ruling, again'] },
  // A resume that returns pass touching no file after a ruling that asked for edits is asked once more.
  emptyresume: { outcome: 'done', calls: ['implementor', 'ruling 1', 'implementor after ruling', 'implementor after ruling, again', 'simplifier'] },
  ruled: { outcome: 'done', calls: ['final read', 'implementor fix 1', 'ruling 1', 'implementor fix 1 after ruling', 'reviewer round 2', 'checks 2'] },
  // The final read sends nothing back and review round 2 is clean: done after one fix round.
  readclean: { outcome: 'done', result: { mergeable: true, fix_rounds: 1 }, calls: ['final read', 'implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'checks 2', 'remove base checkout'], never: ['implementor fix 2'] },
}
// With the final read alongside the second review (FINAL_READ_IN_ROUND_1 false): fix round 1 gets only the reviewers' findings, the
// final read runs with checks 2 and reviewer round 2, and its findings go to the last, unreviewed fix round.
if (!R1) Object.assign(EXPECT, {
  happy: { outcome: 'done', noted: 'Final read remark (not sent back): dup-remark', result: { mergeable: true, fix_rounds: 2 }, has: ['project_file_suggested'], calls: ['implementor', 'base checkout', 'simplifier', 'triggered checks', 'snapshot after simplifier', 'checks 1', 'reviewer', 'base comparison', 'implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'final read', 'checks 2', 'implementor fix 2', 'remove base checkout', 'checks 3'], before: [['implementor fix 1', 'final read']], never: ['project file lines'] },
  probes: { outcome: 'done', result: { mergeable: true, fix_rounds: 2 }, calls: ['checks 1', 'reviewer', 'base comparison', 'checks 2', 'implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'final read', 'checks 3', 'checks 4', 'implementor fix 2'] },
  revert: { outcome: 'open findings', result: { mergeable: false, checks_passed: true }, has: ['open_blocking'], calls: ['implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'final read', 'checks 2', 'implementor fix 2', 'checks 3', 'back to last passing tree'], before: [['implementor fix 1', 'final read']] },
  stillopen: { outcome: 'done', result: { fix_rounds: 2 }, calls: ['implementor fix 1', 'reviewer round 2', 'final read', 'implementor fix 2', 'remove base checkout', 'checks 3'], before: [['implementor fix 1', 'final read']] },
  pfwritten: { outcome: 'done', lacks: ['project_file_suggested'], calls: ['implementor fix 1', 'final read', 'project file lines', 'implementor fix 2', 'checks 3'] },
  ruled: { outcome: 'done', calls: ['implementor fix 1', 'ruling 1', 'implementor fix 1 after ruling', 'reviewer round 2', 'final read', 'checks 2'] },
  readclean: { outcome: 'done', result: { mergeable: true, fix_rounds: 1 }, calls: ['implementor fix 1', 'snapshot for review round', 'reviewer round 2', 'final read', 'checks 2', 'remove base checkout'], before: [['implementor fix 1', 'final read']], never: ['implementor fix 2'] },
})
function expectFailures(r) {
  // Every build result tells the main conversation it has all it needs to relay, so it runs no checking commands of its own.
  if (typeof r.for_the_main_conversation === 'string' && r.outcome !== 'criteria ready' && !r.for_the_main_conversation.includes('run no command')) return ['for_the_main_conversation lacks the no-command line']
  // A set_aside entry with no "gave way to" is a remark: kept in the notes, never reported as a declined finding.
  if (scenario === 'setaside' && (JSON.stringify(r.declined_findings || []).includes('not re-run') || !JSON.stringify(r.notes || []).includes('not re-run') || (r.set_aside || []).length !== 1 || (r.declined_findings || []).length !== 1)) return ['setaside: a remark in set_aside was not kept as a note only']
  const e = EXPECT[scenario]
  if (!e) return []
  const bad = []
  if (e.outcome && !(typeof r.outcome === 'string' && r.outcome.startsWith(e.outcome))) bad.push(`outcome ${JSON.stringify(r.outcome)}, expected ${e.outcome}`)
  let at = 0
  for (const c of e.calls || []) {
    const k = calls.indexOf(c, at)
    if (k < 0) { bad.push(`no call ${JSON.stringify(c)} (in order)`); break }
    at = k + 1
  }
  for (const c of e.never || []) if (calls.includes(c)) bad.push(`unexpected call ${JSON.stringify(c)}`)
  for (const [a, b] of e.before || []) if (calls.indexOf(b) >= 0 && calls.indexOf(b) < calls.indexOf(a)) bad.push(`${JSON.stringify(b)} ran before ${JSON.stringify(a)}`)
  for (const [k, v] of Object.entries(e.result || {})) if (r[k] !== v) bad.push(`${k} ${JSON.stringify(r[k])}, expected ${JSON.stringify(v)}`)
  const filled = k => r[k] !== undefined && !(Array.isArray(r[k]) && r[k].length === 0)
  for (const k of e.has || []) if (!filled(k)) bad.push(`no ${k} in the result`)
  for (const k of e.lacks || []) if (filled(k)) bad.push(`unexpected ${k} in the result`)
  if (e.noted && !JSON.stringify(r.notes || []).includes(e.noted)) bad.push(`no note with ${JSON.stringify(e.noted)}`)
  return bad
}
const run = new Function('args', 'agent', 'parallel', 'phase', 'log', 'return (async()=>{' + src + '})()')
run(argsIn, agent, parallel, () => {}, m => console.log('  log:', m.slice(0, 150)))
  .then(r => { console.log('CALLS:', calls.join(' > ')); console.log('MINOR:', JSON.stringify(r.minor_findings || r.minor)); console.log('SUMMARY:', typeof r.run_summary, (r.run_summary||'').length, '| failing:', JSON.stringify(r.failing_checks), '| checks_passed', r.checks_passed); console.log('OUTCOME:', r.outcome, '| fix_rounds', r.fix_rounds, '| open', JSON.stringify(r.open_blocking), JSON.stringify(r.open_final_read)); const bad = expectFailures(r); if (bad.length) { console.error('ERROR expect', scenario + ':', bad.join('; ')); process.exit(1) } })
  .catch(e => { console.error('ERROR', e); process.exit(1) })
