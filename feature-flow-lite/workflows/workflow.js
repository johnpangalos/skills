export const meta = {
  name: 'workflow',
  description: 'feature-flow-lite as code: Opus criteria, Haiku tests-first build, simplify, red-team review, at most two fix rounds',
  whenToUse:
    'A feature, a small project or a multi-file bug fix, when you want the feature-flow-lite pipeline run as a fixed script instead of by the main conversation. Pass the request as args (a string, or { request, pluginRoot }).',
  phases: [
    { title: 'Criteria', detail: 'project file, acceptance criteria, sibling, hostile inputs, triggered checks' },
    { title: 'Investigate', detail: 'investigator (haiku), existing codebases only' },
    { title: 'Build', detail: 'implementor (haiku), tests first, then the full checks' },
    { title: 'Simplify', detail: 'simplifier (haiku), reverted if it breaks the checks' },
    { title: 'Review', detail: 'one red-team reviewer (haiku), blocking findings back to the implementor' },
    { title: 'Final read', detail: 'the whole diff against the sibling and hostile inputs' },
  ],
}

// The same flow as SKILL.md, with the parts the mod enforces done by the
// script instead: every implementor and reviewer handoff is built here from one
// ACCEPTANCE CRITERIA and one TRIGGERED CHECKS block, the reviewer's [blocking]
// findings go to the implementor in its own words, a [minor] finding that says a
// test can't fail is treated as [blocking], and a fix round is any implementor
// call after the first, two at most. When the implementor stops on criteria that
// contradict each other, an Opus ruling decides (the orchestrator's job in the
// skill) and the same round resumes with it; two rulings at most. The full checks
// run once per round as their own step (the skill's mod caches repeats; nothing
// does here), so the implementor runs only targeted tests and the quick checks,
// and the checks step sets aside tests that pass alone or fail on the base tree, never one the change added or edited.

const request = typeof args === 'string' ? args : args?.request
if (typeof request !== 'string' || request.trim() === '') {
  throw new Error('feature-flow-lite:workflow needs the request as args: a string, or { request, pluginRoot }.')
}
const pluginRootHint = typeof args === 'object' && args !== null && typeof args.pluginRoot === 'string' ? args.pluginRoot : undefined

const MAX_FIX_ROUNDS = 2
const MAX_RULINGS = 2

// The roles' pins, as in agents/*.md. Passed on every call so the pins hold
// whatever the session's model is.
const ROLES = {
  investigator: { agentType: 'feature-flow-lite:investigator', model: 'haiku', effort: 'low' },
  implementor: { agentType: 'feature-flow-lite:implementor', model: 'haiku', effort: 'medium' },
  simplifier: { agentType: 'feature-flow-lite:simplifier', model: 'haiku', effort: 'medium' },
  reviewer: { agentType: 'feature-flow-lite:reviewer', model: 'haiku', effort: 'medium' },
}
// Running commands and taking snapshots is mechanical.
const RUNNER = { model: 'haiku', effort: 'low' }

// A tree object for the whole working tree, ignored files aside, without
// touching the real index. `git diff <tree> <tree>` then shows new files too.
const SNAPSHOT =
  't=$(mktemp) && { cp "$(git rev-parse --git-path index)" "$t" 2>/dev/null || rm -f "$t"; } && ' +
  'GIT_INDEX_FILE="$t" git add -A && GIT_INDEX_FILE="$t" git write-tree; rm -f "$t"'
const diffSince = tree => `git diff ${tree} "$(${SNAPSHOT})"`

// ---- Schemas -------------------------------------------------------------

const FINDING = {
  type: 'object',
  properties: {
    tag: { type: 'string', enum: ['blocking', 'minor', 'note'] },
    text: { type: 'string', description: 'The finding in your own words; for a reproduced one, the command and the failing line.' },
  },
  required: ['tag', 'text'],
}
const CHECK_LINE = {
  type: 'object',
  properties: {
    command: { type: 'string' },
    result: { type: 'string', enum: ['pass', 'fail'] },
  },
  required: ['command', 'result'],
}
// The agents' result template, as data.
const RESULT = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['pass', 'fail', 'blocked'] },
    summary: { type: 'string', description: '2-3 sentences. The implementor lists each criterion with the test that covers it.' },
    files_touched: { type: 'array', items: { type: 'string' }, description: 'Repo-relative paths, empty for none.' },
    findings: { type: 'array', items: FINDING },
    checks: { type: 'array', items: CHECK_LINE, description: 'Commands and probes run, one per entry, the passing ones included.' },
    open_questions: { type: 'string', description: '"none" if none.' },
  },
  required: ['status', 'summary', 'files_touched', 'findings', 'checks', 'open_questions'],
}
const INVESTIGATION = {
  ...RESULT,
  properties: {
    ...RESULT.properties,
    conventions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Conventions this kind of change must follow here (changelog, docs, registries, test layout), one per entry, each a testable statement.',
    },
  },
  required: [...RESULT.required, 'conventions'],
}
const SETUP = {
  type: 'object',
  properties: {
    plugin_root: { type: 'string', description: 'Absolute path of the feature-flow-lite folder you read SKILL.md and references/checks.md from.' },
    project_file: {
      type: 'object',
      properties: {
        written: { type: 'boolean', description: 'True if you wrote FEATURE_FLOW.md in this run.' },
        lines_added: { type: 'array', items: { type: 'string' } },
      },
      required: ['written', 'lines_added'],
    },
    existing_codebase: { type: 'boolean', description: 'False only for a new project in an empty repo.' },
    base_tree: { type: 'string', description: 'The output of the snapshot command.' },
    goal: { type: 'string' },
    files: { type: 'string', description: 'Paths to read or change and what you know about them, the sibling path included.' },
    constraints: { type: 'string' },
    acceptance_criteria: {
      type: 'string',
      description: 'The full list, one "- " line per criterion with its hostile inputs indented beneath it.',
    },
    approved_differences: { type: 'string', description: 'Wrappers only; empty otherwise.' },
    targeted_check: { type: 'string', description: 'How to run one test file or package.' },
    full_checks: { type: 'array', items: { type: 'string' }, description: 'Every command the project file lists under Checks: Full, in order.' },
    quick_checks: {
      type: 'array',
      items: { type: 'string' },
      description: 'The full checks that are not a run of the whole test suite (lint, format, type check), in order; empty if every one is.',
    },
    run_it: { type: 'string', description: "The project file's Run it line." },
    project_checklist: { type: 'string', description: "The project file's Reviewer checklist, word for word." },
    checks_catalog: {
      type: 'array',
      description: 'Every "## " section of references/checks.md, in file order.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'The heading text after "## ".' },
          text: { type: 'string', description: 'The section exactly as in the file: "## <title>", a blank line, then its body, byte for byte.' },
        },
        required: ['title', 'text'],
      },
    },
    triggered: { type: 'array', items: { type: 'string' }, description: 'Titles of the checks whose trigger the request or the criteria already match.' },
  },
  required: [
    'plugin_root', 'project_file', 'existing_codebase', 'base_tree', 'goal', 'files', 'constraints', 'acceptance_criteria',
    'approved_differences', 'targeted_check', 'full_checks', 'quick_checks', 'run_it', 'project_checklist', 'checks_catalog', 'triggered',
  ],
}
const CHECK_RUN = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          command: { type: 'string' },
          passed: { type: 'boolean' },
          failing_lines: { type: 'string', description: 'Only the failing lines, at most ~20; empty when it passed.' },
          not_the_change: {
            type: 'string',
            description: 'Tests that failed in the full run but passed when re-run alone, or failed the same way on the base tree, each with which; never a test file the change added or edited; empty if none.',
          },
        },
        required: ['command', 'passed', 'failing_lines', 'not_the_change'],
      },
    },
    tree: { type: 'string', description: 'The output of the snapshot command.' },
  },
  required: ['results', 'tree'],
}
const RULING = {
  type: 'object',
  properties: {
    decided: { type: 'boolean', description: 'False only when the request leaves a choice users would see, which only they can make.' },
    ruling: {
      type: 'string',
      description: 'What the implementor does now, in a few sentences: which criterion wins and why, and each test to change because it encodes the one that lost.',
    },
    acceptance_criteria: { type: 'string', description: 'The full list again, the losing line rewritten; every other line unchanged.' },
    question: { type: 'string', description: 'When not decided: the one question for the user. Empty otherwise.' },
  },
  required: ['decided', 'ruling', 'acceptance_criteria', 'question'],
}
const FINAL_READ = {
  type: 'object',
  properties: {
    send_back: { type: 'array', items: { type: 'string' }, description: 'What a maintainer would send back, one item each, with the file and line.' },
    project_file_lines_added: { type: 'array', items: { type: 'string' } },
  },
  required: ['send_back', 'project_file_lines_added'],
}

// ---- Criteria ------------------------------------------------------------

phase('Criteria')

const setup = await agent(
  [
    'You are the orchestrator of a feature-flow-lite run. You write the acceptance criteria; you never edit code or tests.',
    '',
    `REQUEST:\n${request.trim()}`,
    '',
    '1. Find the feature-flow-lite folder.' +
      (pluginRootHint ? ` It is ${pluginRootHint}.` : '') +
      ' Otherwise find references/checks.md: first ' +
      "`find ~/.claude \"$PWD\" -path '*feature-flow-lite*/references/checks.md' -not -path '*/evals/*' 2>/dev/null`, " +
      "and if that finds nothing (a plugin loaded with --plugin-dir), `find / -xdev -path '*feature-flow-lite*/references/checks.md' " +
      "-not -path '*/evals/*' -not -path '/proc/*' 2>/dev/null`. Prefer a folder that also has workflows/workflow.js, and the " +
      'highest version among several.',
    '2. Read its SKILL.md: the "Project file" section, and step 1 of "Flow" (acceptance criteria, the sibling, hostile inputs). ' +
      'Do what they say, here, yourself: read or write FEATURE_FLOW.md at the repo root (from templates/project-criteria.md if it is missing), ' +
      'then write the acceptance criteria with the sibling and hostile inputs. Spawn no agents.',
    '3. If the current folder is not inside a git repository, run `git init` and say so in constraints.',
    `4. After FEATURE_FLOW.md is final, run this and return its output as base_tree:\n${SNAPSHOT}`,
    '5. Read references/checks.md and return every "## " section in checks_catalog, copied exactly: same words, same line breaks. ' +
      'Under triggered, list the titles of the sections whose trigger the request or your criteria already match. Usually 0 to 3.',
    '6. full_checks are every command under Checks: Full in the project file, even ones the request did not name. ' +
      'quick_checks are those of them that do not run the whole test suite (lint, format, type check).',
  ].join('\n'),
  { label: 'criteria', phase: 'Criteria', schema: SETUP },
)
if (!setup) throw new Error('feature-flow-lite:workflow: the criteria step returned nothing.')

const catalog = new Map(setup.checks_catalog.map(c => [c.title.trim(), c.text.trim()]))
if (catalog.size === 0) log('references/checks.md was not read: TRIGGERED CHECKS will be empty.')
let triggered = setup.triggered.map(t => t.trim()).filter(t => catalog.has(t))
const dropped = setup.triggered.filter(t => !catalog.has(t.trim()))
if (dropped.length) log(`Not in references/checks.md, dropped: ${dropped.join(', ')}`)

const notes = []
const ran = ['criteria']
const note = text => {
  notes.push(text)
  log(text)
}

let files = setup.files.trim()
let constraints = setup.constraints.trim()
let criteria = setup.acceptance_criteria.trim()

// ---- Investigate ---------------------------------------------------------

if (setup.existing_codebase) {
  phase('Investigate')
  const found = await agent(
    [
      `GOAL: ${setup.goal}`,
      `FILES: ${files}`,
      `ACCEPTANCE CRITERIA:\n${criteria}`,
      '',
      'Under conventions, list each convention a change like this has to follow here, as a testable statement. ' +
        'Only where this change does what the code you copy it from does: where it differs (it buffers what that code ' +
        'streams, say), write what the convention becomes here, or leave it out.',
    ].join('\n'),
    { ...ROLES.investigator, label: 'investigator', phase: 'Investigate', schema: INVESTIGATION },
  )
  ran.push('investigator')
  if (found) {
    const lines = found.findings.map(f => `- ${f.text}`).join('\n')
    if (lines) {
      files += `\nFrom the investigator:\n${lines}`
      constraints += `\nFrom the investigator: respect the conventions, callers and risks listed under FILES.`
    }
    const fresh = found.conventions.map(c => c.trim()).filter(c => c && !criteria.includes(c))
    if (fresh.length) criteria += `\n${fresh.map(c => `- ${c}`).join('\n')}`
  } else {
    note('The investigator returned nothing; the implementor works from the criteria alone.')
  }
}
// From here on the criteria block is fixed, but for a ruling: every handoff carries it unchanged.

const triggeredBlock = () =>
  triggered.length ? `TRIGGERED CHECKS:\n\n${triggered.map(t => catalog.get(t)).join('\n\n')}` : 'TRIGGERED CHECKS: none'

function handoff(role, extra) {
  const checks =
    role === 'reviewer'
      ? `CHECKS: run it with: ${setup.run_it}. The orchestrator has run the full checks; don't re-run them.`
      : `CHECKS: while working: ${setup.targeted_check}\nAt the end, once: ${[setup.targeted_check, ...setup.quick_checks].join(' && ')}\n` +
        `The full checks (${setup.full_checks.join(' && ')}) run as their own step right after you; don't run them.`
  return [
    `GOAL: ${setup.goal}`,
    `FILES: ${files}`,
    `CONSTRAINTS: ${constraints}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    setup.approved_differences.trim() ? `APPROVED DIFFERENCES: ${setup.approved_differences.trim()}` : '',
    checks,
    role === 'reviewer' ? `PROJECT CHECKLIST: ${setup.project_checklist}` : '',
    triggeredBlock(),
    ...extra,
  ]
    .filter(Boolean)
    .join('\n')
}

// ---- Helpers -------------------------------------------------------------

const TEST_DIRS = new Set(['test', 'tests', '__tests__', 'spec'])
const TEST_BASENAME = /^test_|_test\.[^/]+$|\.test\.[^/]+$|\.spec\.[^/]+$/
function isTestFile(path) {
  const parts = path.split('/')
  const base = parts.pop() ?? ''
  return parts.some(part => TEST_DIRS.has(part)) || TEST_BASENAME.test(base)
}

// A finding that says a test can't catch the bug it is for (as in hooks/register.ts).
const WEAK_TEST = new RegExp(
  [
    "test(?:s)? (?:that )?(?:can'?t|cannot|can not|could not|couldn'?t|doesn'?t|does not|never) (?:fail|catch|detect)",
    "(?:can'?t|cannot|doesn'?t|does not|never) fail",
    '(?:still )?pass(?:es|ed)? (?:with|without|even with|on|against) (?:the )?(?:lock|code|fix|change|guard|check)[^.;]*(?:removed|reverted|broken|deleted|unchanged|disabled|gone)',
    'passes? on the unchanged',
    "(?:wouldn'?t|would not|won'?t) (?:fail|catch)",
    'catch(?:es)? (?:a |the )?(?:lock|race)[^.;]* only (?:when|if) widened',
    '(?:would|will|does) (?:still )?pass (?:with|on|against|even with|despite) (?:the |this |that )?(?:bug|mutant|mutation|regression|broken)',
    "(?:can'?t|cannot|doesn'?t|does not) (?:see|observe|detect|notice) (?:the |this |that )?(?:bug|duplicate|race|regression|difference)",
  ].join('|'),
  'i',
)

// The reviewer's [blocking] findings, plus any [minor] one that says a test can't fail.
function blockingOf(review) {
  if (!review) return []
  const blocking = review.findings.filter(f => f.tag === 'blocking').map(f => f.text)
  const weak = review.findings.filter(f => f.tag === 'minor' && /test/i.test(f.text) && WEAK_TEST.test(f.text)).map(f => f.text)
  if (weak.length) note(`Treated ${weak.length} [minor] finding(s) that say a test can't fail as [blocking].`)
  return [...blocking, ...weak]
}

let implementorCalls = 0
let fixRounds = 0
let testsTouched = false
let blocked
let question
const rulings = []

// The orchestrator's ruling on what stopped the implementor. Returns the ruling
// text, or undefined when only the user can decide (question is then set).
async function rule(phaseName, stopped) {
  const ruling = await agent(
    [
      'You are the orchestrator of a feature-flow-lite run. The implementor stopped: it found the acceptance criteria, ' +
        'or a criterion and a test, contradicting each other, and deciding which wins is your job, not its. Edit no code or test.',
      `REQUEST:\n${request.trim()}`,
      `ACCEPTANCE CRITERIA:\n${criteria}`,
      setup.approved_differences.trim() ? `APPROVED DIFFERENCES: ${setup.approved_differences.trim()}` : '',
      `WHAT STOPPED IT:\n${stopped.summary}\n${stopped.findings.map(f => `- [${f.tag}] ${f.text}`).join('\n')}\n${stopped.open_questions}`,
      '',
      'Decide from the request first, then the standard or the existing code it points to; read the code if you need to. ' +
        'Pick the reading a maintainer of this repo would merge. Set decided to false only if the request leaves a choice ' +
        'users would see and gives nothing to decide it by.',
    ]
      .filter(Boolean)
      .join('\n'),
    { label: `ruling ${rulings.length + 1}`, phase: phaseName, schema: RULING },
  )
  ran.push('ruling')
  if (!ruling) return undefined
  if (!ruling.decided) {
    question = ruling.question
    note(`Only the user can decide: ${ruling.question}`)
    return undefined
  }
  rulings.push(ruling.ruling)
  if (ruling.acceptance_criteria.trim()) criteria = ruling.acceptance_criteria.trim()
  note(`Ruling ${rulings.length}: ${ruling.ruling}`)
  return ruling.ruling
}

async function implementorCall(label, phaseName, extra) {
  const result = await agent(handoff('implementor', extra), { ...ROLES.implementor, label, phase: phaseName, schema: RESULT })
  ran.push(label)
  if (!result) note(`${label} returned nothing.`)
  else if (result.files_touched.some(isTestFile)) testsTouched = true
  return result
}

// One implementor call; a fix round when it isn't the first. Undefined when no
// fix round is left. A ruling resumes the same round: the round was cut short
// by the criteria, not by the implementor.
async function implement(label, phaseName, extra) {
  if (implementorCalls > 0) {
    if (fixRounds >= MAX_FIX_ROUNDS) return undefined
    fixRounds += 1
    if (fixRounds === MAX_FIX_ROUNDS) log('This is the second fix round, the last one.')
  }
  implementorCalls += 1
  let result = await implementorCall(label, phaseName, extra)
  while (result && result.status === 'blocked' && rulings.length < MAX_RULINGS) {
    const ruling = await rule(phaseName, result)
    if (ruling === undefined) break
    result = await implementorCall(`${label} after ruling`, phaseName, [
      ...extra,
      `ORCHESTRATOR'S RULING: (this settles what stopped you; the criteria above already say so, and it overrides "don't edit" for the tests it names)\n${ruling}`,
    ])
  }
  if (!result) return null
  if (result.status === 'blocked') {
    blocked = `${label}: ${result.summary} ${result.open_questions}`
    note(`The implementor is blocked: ${result.summary}`)
  }
  if (!testsTouched) note(`${label} changed no test files; the acceptance criteria require tests.`)
  return result
}

let checkRuns = 0
async function runChecks(phaseName) {
  checkRuns += 1
  const result = await agent(
    [
      'From the repo root, run each command below once, in order, and report each result. Edit no file.',
      ...setup.full_checks.map(c => `- ${c}`),
      'For a failing command, quote only the failing lines, at most about 20.',
      'A test run can fail for reasons that are not this change: a machine under load, a test killed for memory, a failure already on the base commit. ' +
        'So for a failing test command, re-run only its failing test files, alone, once. For any that still fail, run them again on the base tree: ' +
        `\`p=$(mktemp) && git diff --binary ${setup.base_tree.trim()} "$(${SNAPSHOT})" > "$p" && git apply -R "$p" && { <the failing test files>; ` +
        'git apply "$p"; } ; rm -f "$p"` (it takes the change out, runs them, and puts the change back; run `git status --short` after to confirm). ' +
        'List under not_the_change the tests that passed alone or failed the same way on the base tree. The command passed if nothing else failed. ' +
        `Never set aside a test file this change added or edited (\`git diff --name-only ${setup.base_tree.trim()} "$(${SNAPSHOT})"\` lists them): ` +
        'a new test that fails under load is flaky, and that is the change\'s to fix, so it stays failing.',
      `Then run this and return its output as tree:\n${SNAPSHOT}`,
    ].join('\n'),
    { ...RUNNER, label: `checks ${checkRuns}`, phase: phaseName, schema: CHECK_RUN },
  )
  if (!result) return { passed: false, failing: 'the checks step returned nothing', tree: undefined }
  for (const r of result.results) {
    if (r.not_the_change.trim()) note(`checks ${checkRuns}: set aside as not this change (${r.command}): ${r.not_the_change.trim()}`)
  }
  const failing = result.results
    .filter(r => !r.passed)
    .map(r => `${r.command}\n${r.failing_lines}`)
    .join('\n\n')
  return { passed: failing === '', failing, tree: result.tree.trim() }
}

// Checks, and failing checks back to the implementor while fix rounds are left.
async function checkAndFix(phaseName) {
  let checks = await runChecks(phaseName)
  while (!checks.passed && !blocked) {
    const fixed = await implement(`implementor fix ${fixRounds + 1}`, phaseName, [`FAILING CHECKS: (fix these)\n${checks.failing}`])
    if (fixed === undefined) break
    checks = await runChecks(phaseName)
  }
  return checks
}

function report(outcome, extra) {
  return {
    for_the_main_conversation:
      'Relay this report to the user and stop. Edit no file and run no fix yourself, whatever the outcome and however small ' +
      'the fix looks: an edit here skips the tests-first build, the checks and the review. List what is open' +
      (question ? `, ask the user "${question}"` : '') +
      ', and offer another run of the workflow with the answer added to the request.',
    outcome,
    fix_rounds: fixRounds,
    agents_ran: ran,
    project_file: setup.project_file,
    acceptance_criteria: criteria,
    triggered_checks: triggered,
    base_tree: setup.base_tree.trim(),
    diff_command: diffSince(setup.base_tree.trim()),
    rulings,
    question_for_the_user: question,
    notes,
    ...extra,
  }
}

// ---- Build ---------------------------------------------------------------

phase('Build')
await implement('implementor', 'Build', [])
if (blocked) return report('blocked', { blocked })
let checks = await checkAndFix('Build')
if (blocked) return report('blocked', { blocked })
if (!checks.passed) return report('checks failing', { failing_checks: checks.failing })

// ---- Simplify ------------------------------------------------------------

phase('Simplify')
const beforeSimplify = checks.tree
const simplified = await agent(
  [
    `GOAL: ${setup.goal}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    `The change is: ${diffSince(setup.base_tree.trim())}`,
    `Targeted tests: ${setup.targeted_check}`,
  ].join('\n'),
  { ...ROLES.simplifier, label: 'simplifier', phase: 'Simplify', schema: RESULT },
)
ran.push('simplifier')
if (simplified && simplified.files_touched.length > 0) {
  checks = await runChecks('Simplify')
  if (!checks.passed) {
    note('The simplifier broke the checks; its edits were reverted.')
    await agent(
      [
        `Put the working tree back to tree ${beforeSimplify}, which is how it was before the last edits. Edit nothing else.`,
        `- Files added since: \`git diff --name-only --diff-filter=A ${beforeSimplify} "$(${SNAPSHOT})"\`. Delete each.`,
        `- Every other changed file: \`git diff --name-only --diff-filter=a ${beforeSimplify} "$(${SNAPSHOT})"\`, then ` +
          `\`git restore --source=${beforeSimplify} --worktree -- <those paths>\`.`,
        `- Confirm \`${diffSince(beforeSimplify)}\` prints nothing.`,
        'Return what you did in two lines.',
      ].join('\n'),
      { ...RUNNER, label: 'revert simplifier', phase: 'Simplify' },
    )
    checks = { passed: true, failing: '', tree: beforeSimplify }
  }
}

// ---- Review --------------------------------------------------------------

phase('Review')
if (catalog.size > 0) {
  const titles = [...catalog.keys()]
  const picked = await agent(
    [
      `Read the change: \`${diffSince(setup.base_tree.trim())}\`. Then read each check below and pick every one whose Trigger the diff matches. ` +
        "Usually 2 to 5 match; don't pick one that doesn't.",
      '',
      ...[...catalog.values()],
    ].join('\n'),
    {
      label: 'triggered checks',
      phase: 'Review',
      effort: 'low',
      schema: {
        type: 'object',
        properties: { titles: { type: 'array', items: { type: 'string', enum: titles } } },
        required: ['titles'],
      },
    },
  )
  if (picked) triggered = titles.filter(t => triggered.includes(t) || picked.titles.includes(t))
}
// From here on TRIGGERED CHECKS is fixed too.

let review = await agent(
  handoff('reviewer', [`THE CHANGE: \`${diffSince(setup.base_tree.trim())}\``]),
  { ...ROLES.reviewer, label: 'reviewer', phase: 'Review', schema: RESULT },
)
ran.push('reviewer')
let blocking = blockingOf(review)
const minor = () => (review ? review.findings.filter(f => f.tag === 'minor').map(f => f.text) : [])

while (blocking.length > 0 && !blocked) {
  const before = checks.tree
  const fixed = await implement(`implementor fix ${fixRounds + 1}`, 'Review', [
    `REVIEWER'S BLOCKING FINDINGS: (the reviewer's own words; fix each one)\n${blocking.map(b => `- ${b}`).join('\n')}`,
    "Don't edit the acceptance criteria, the triggered checks, or a test the reviewer named.",
  ])
  if (fixed === undefined) break
  if (blocked) break
  checks = await checkAndFix('Review')
  if (!checks.passed) break
  review = await agent(
    handoff('reviewer', [
      `ROUND 2: review only the hunks that changed: \`${diffSince(before)}\`. The whole change: \`${diffSince(setup.base_tree.trim())}\`.`,
      `YOUR EARLIER BLOCKING FINDINGS: (re-run the probe behind each; say which now pass)\n${blocking.map(b => `- ${b}`).join('\n')}`,
    ]),
    { ...ROLES.reviewer, label: `reviewer round ${fixRounds + 1}`, phase: 'Review', schema: RESULT },
  )
  ran.push('reviewer')
  blocking = blockingOf(review)
}
if (blocked) return report('blocked', { blocked, open_blocking: blocking, minor: minor() })
if (!checks.passed) return report('checks failing', { failing_checks: checks.failing, open_blocking: blocking, minor: minor() })

// ---- Final read ----------------------------------------------------------

phase('Final read')
const final = await agent(
  [
    "You are the orchestrator of a feature-flow-lite run. Do step 8 of the skill's Flow (the final read) and the last paragraph of its Project file section.",
    `SKILL.md is in ${setup.plugin_root}.`,
    `Read the whole change as a maintainer would: \`${diffSince(setup.base_tree.trim())}\`. Edit no code or test.`,
    `FILES (the sibling is named here): ${files}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    blocking.length ? `OPEN BLOCKING FINDINGS (no fix round left):\n${blocking.map(b => `- ${b}`).join('\n')}` : '',
    'Under send_back, list what a maintainer would send back (a missing capability, a wrong edge case, a docs sentence the code ' +
      "doesn't back, an edit to an unrelated line). Then add to FEATURE_FLOW.md one line per thing this run taught it, never " +
      'removing a line the user wrote, and list the lines you added.',
  ]
    .filter(Boolean)
    .join('\n'),
  { label: 'final read', phase: 'Final read', schema: FINAL_READ },
)
ran.push('final read')
let sendBack = final ? final.send_back : []
if (sendBack.length > 0 && blocking.length === 0) {
  const fixed = await implement(`implementor fix ${fixRounds + 1}`, 'Final read', [
    `FINAL READ FINDINGS: (fix each one)\n${sendBack.map(s => `- ${s}`).join('\n')}`,
  ])
  if (fixed !== undefined && !blocked) {
    checks = await checkAndFix('Final read')
    if (checks.passed) sendBack = []
  }
}

return report(blocked ? 'blocked' : checks.passed && blocking.length === 0 && sendBack.length === 0 ? 'done' : 'open findings', {
  blocked,
  failing_checks: checks.passed ? undefined : checks.failing,
  open_blocking: blocking,
  open_final_read: sendBack,
  minor: minor(),
  project_file_lines_added: final ? final.project_file_lines_added : [],
  checks_passed: checks.passed,
})
