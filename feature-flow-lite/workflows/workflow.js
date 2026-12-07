export const meta = {
  name: 'workflow',
  description: 'feature-flow-lite as code: Opus criteria, Haiku map, Haiku build (optionally several side by side), simplify, red-team and base-behavior review, at most two fix rounds',
  whenToUse:
    'A feature, a small project or a multi-file bug fix, when you want the feature-flow-lite pipeline run as a fixed script instead of by the main conversation. Pass the request as args: a string, or { request, pluginRoot, mode, setup, candidates }.',
  phases: [
    { title: 'Criteria', detail: 'project file, acceptance criteria, sibling, hostile inputs, a brief for later steps' },
    { title: 'Investigate', detail: 'investigator (haiku): files, callers and conventions for the build' },
    { title: 'Build', detail: 'implementors (haiku), tests first; with candidates > 1, side by side in separate checkouts and the best passing one is kept' },
    { title: 'Simplify', detail: 'simplifier (haiku), then the first check run; its edits are undone if the checks fail' },
    { title: 'Review', detail: 'red-team reviewer and a base-behavior comparison (haiku); blocking findings back to the implementor' },
    { title: 'Final read', detail: 'the whole diff against the sibling and hostile inputs' },
  ],
}

// The same flow as SKILL.md, with the parts the mod enforces done by the
// script instead: every implementor and reviewer handoff is built here from one
// ACCEPTANCE CRITERIA and one TRIGGERED CHECKS block, the reviewer's [blocking]
// findings go to the implementor in its own words, a [minor] finding that says a
// test can't fail is treated as [blocking], and a fix round is any implementor
// call after the first, two at most,
// and the review loop leaves the last one for the final read. When the implementor stops on criteria that
// contradict each other, an Opus ruling decides and the same round resumes with
// it; two rulings at most. The full checks run once per round as their own step,
// so the implementor runs only targeted tests and the quick checks, and the checks
// step sets aside tests that pass alone or fail on the base tree, never one the
// change added or edited.
//
// What a script does that the skill's conversation can't, or doesn't reliably:
// - Optional parallel builds. With `candidates` above 1 (default 1, at most 3) the
//   first build runs that many times in separate git worktrees. The one that passes
//   the checks with the fewest blocking review findings is kept; its review is the
//   first review. Off by default: it cost time without improving results in testing.
// - Back to green. A fix round that leaves the checks failing with no round left
//   is undone: the tree goes back to the last one that passed, and what that round
//   was sent stays open in the report.
// - A base comparison. A second Haiku reviewer runs the same probes on the change
//   and on the base tree and reports what moved. Only a difference it reproduced on
//   both trees, which the request didn't ask for, counts as blocking; findings about
//   new behavior with no base counterpart are minor.
// - Fewer Opus re-reads. The criteria step reads the code itself (writing the
//   criteria from an investigator's map first lost the sibling's docs and output
//   details in testing) and hands a short brief to the final read and the rulings,
//   which don't re-read the skill or the repo. Picking the triggered checks from
//   the diff is Haiku's.
// - Two ways in. mode 'criteria' stops after the criteria and returns them, for the
//   user to edit; passing that setup back in builds from it. While a build runs,
//   the main conversation can leave a note in the steer file the run logs at the
//   start: each checks step reads it, and the note goes into every later handoff
//   (or stops the run, if it says so).
// - A run summary in what it returns, for follow-up questions. (Writing it into
//   .git needed an approval an unattended run can't give.)
// - A blocked end runs the checks once and, if they fail, goes back to the last
//   tree that passed.
// - One check run before review. A single build goes straight to the simplifier,
//   and the full checks run once, on the simplified tree; only if they fail are the
//   simplifier's edits undone and the checks run again before any fix round.

const opts = typeof args === 'object' && args !== null ? args : {}
const request = typeof args === 'string' ? args : opts.request
if (typeof request !== 'string' || request.trim() === '') {
  throw new Error('feature-flow-lite:workflow needs the request as args: a string, or { request, pluginRoot, mode, setup, candidates }.')
}
const pluginRootHint = typeof opts.pluginRoot === 'string' ? opts.pluginRoot : undefined
const MODE = opts.mode === 'criteria' ? 'criteria' : 'build'
const CANDIDATES = Number.isInteger(opts.candidates) ? Math.max(1, Math.min(3, opts.candidates)) : 1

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
// Running commands, taking snapshots and matching triggers is mechanical.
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
    git_dir: { type: 'string', description: 'The output of `git rev-parse --absolute-git-dir`, run after step 3.' },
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
    unchanged_behaviors: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Behavior the change must leave exactly as on the base commit, one per entry, each something a probe can observe the same way before and ' +
        'after: what the request says stays the same, and what the code being changed does today that the request does not ask to change.',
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
    brief: {
      type: 'string',
      description:
        'At most about 25 lines for the later Opus steps, so they need not re-read the repo: the sibling and what it does that the change shares, ' +
        'the files that matter and their roles, the conventions, and the risky inputs. Facts only, with paths.',
    },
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
    'plugin_root', 'git_dir', 'project_file', 'existing_codebase', 'base_tree', 'goal', 'files', 'constraints', 'acceptance_criteria',
    'unchanged_behaviors', 'approved_differences', 'targeted_check', 'full_checks', 'quick_checks', 'run_it', 'project_checklist', 'brief',
    'checks_catalog', 'triggered',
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
    changed_lines: { type: 'number', description: 'Insertions plus deletions from the shortstat command; 0 if none.' },
    steer_text: { type: 'string', description: 'The steer file\'s whole text, word for word; empty if there was none.' },
    steer_stop: { type: 'boolean', description: 'True only if the steer file asks the run to stop.' },
  },
  required: ['results', 'tree', 'changed_lines', 'steer_text', 'steer_stop'],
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
const TREE = {
  type: 'object',
  properties: {
    tree: { type: 'string', description: 'The output of the snapshot command at the end.' },
    did: { type: 'string', description: 'What you did, in two lines.' },
  },
  required: ['tree', 'did'],
}
const WORKTREES = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'True only if every checkout exists and its targeted test ran.' },
    dirs: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of the checkouts, in order.' },
    error: { type: 'string', description: 'What failed, if anything; empty otherwise.' },
  },
  required: ['ok', 'dirs', 'error'],
}
const APPLIED = {
  type: 'object',
  properties: {
    main_tree: { type: 'string', description: 'The snapshot of the main checkout after applying.' },
    build_tree: { type: 'string', description: 'The snapshot of the chosen checkout.' },
    did: { type: 'string', description: 'What you did, in two lines, and any command that failed.' },
  },
  required: ['main_tree', 'build_tree', 'did'],
}

// ---- State ---------------------------------------------------------------

const notes = []
const history = [] // one line per implementor, reviewer and checks result, for the run summary
const steering = [] // notes the main conversation left in the steer file
let stopRequested = false
const ran = []
const note = text => {
  notes.push(text)
  log(text)
}

let setup
if (opts.setup !== undefined) {
  // A build from criteria a 'criteria' run returned, maybe edited by the user.
  setup = opts.setup
  const missing = SETUP.required.filter(k => setup === null || typeof setup !== 'object' || !(k in setup))
  if (missing.length) throw new Error(`feature-flow-lite:workflow: args.setup is missing ${missing.join(', ')}; pass the setup a 'criteria' run returned.`)
  log('Building from the criteria passed in.')
} else {
  // ---- Criteria ----------------------------------------------------------

  phase('Criteria')
  setup = await agent(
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
        'then write the acceptance criteria with the sibling and hostile inputs. Name the sibling first under files. Spawn no agents. ' +
        'Where the change makes a platform feature work (an HTML attribute, an ARIA role, a standard header or status code, a CLI or ' +
        "file-format convention), that platform's rules for it are criteria too: which elements, values or forms it applies to, and what " +
        'happens where it cannot apply. Write them from the specification, not from helpers the repo already has (a helper written for ' +
        'another purpose often covers only the common case), and give each a hostile input. A build that narrows a rule to the common case is wrong.',
      '3. If the current folder is not inside a git repository, run `git init` and say so in constraints.',
      `4. After FEATURE_FLOW.md is final, run this and return its output as base_tree:\n${SNAPSHOT}`,
      '5. Read references/checks.md and return every "## " section in checks_catalog, copied exactly: same words, same line breaks. ' +
        'Under triggered, list the titles of the sections whose trigger the request or your criteria already match. Usually 0 to 3.',
      '6. full_checks are every command under Checks: Full in the project file, even ones the request did not name. ' +
        'quick_checks are those of them that do not run the whole test suite (lint, format, type check).',
      '7. Under unchanged_behaviors, list what must behave exactly as on the base commit, each as something a probe can observe ' +
        "(\"without autoFocus, opening a Popover focuses its first focusable control\"). Under brief, write the short brief the final read " +
        'will work from instead of the repo.',
    ]
      .filter(Boolean)
      .join('\n'),
    { label: 'criteria', phase: 'Criteria', schema: SETUP },
  )
  if (!setup) throw new Error('feature-flow-lite:workflow: the criteria step returned nothing.')
  ran.push('criteria')

  if (MODE === 'criteria') {
    return {
      for_the_main_conversation:
        "Show the user the acceptance criteria and the behavior that must stay unchanged, and ask what to change. Then run the workflow again with args { request, setup }: this request, and this setup with acceptance_criteria (and unchanged_behaviors, if they changed it) replaced by the user's version, everything else as it is. Edit no file yourself.",
      outcome: 'criteria ready',
      acceptance_criteria: setup.acceptance_criteria,
      unchanged_behaviors: setup.unchanged_behaviors,
      project_file: setup.project_file,
      request: request.trim(),
      setup,
    }
  }
}

const catalog = new Map(setup.checks_catalog.map(c => [c.title.trim(), c.text.trim()]))
if (catalog.size === 0) log('references/checks.md was not read: TRIGGERED CHECKS will be empty.')
let triggered = setup.triggered.map(t => t.trim()).filter(t => catalog.has(t))
const dropped = setup.triggered.filter(t => !catalog.has(t.trim()))
if (dropped.length) log(`Not in references/checks.md, dropped: ${dropped.join(', ')}`)

const base = setup.base_tree.trim()
const steerFile = `${setup.git_dir.trim().replace(/\/+$/, '')}/ff-steer.md`
log(`To steer this run, write a note to ${steerFile}. It is read at the next checks step; a note that says to stop ends the run there.`)

let files = setup.files.trim()
let constraints = setup.constraints.trim()
let criteria = setup.acceptance_criteria.trim()
const unchanged = setup.unchanged_behaviors.map(b => b.trim()).filter(Boolean)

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
const notesBlock = () =>
  steering.length ? `NOTES FROM THE USER, SENT DURING THE RUN: (where one conflicts with the criteria, the note wins)\n${steering.map(s => `- ${s}`).join('\n')}` : ''
// Where a parallel build works: its own checkout, never the main one.
const workIn = dir =>
  dir
    ? `WHERE: work only in ${dir}, a separate checkout of this repo made for this build. cd there before anything else; every path above is ` +
      'relative to it. Never read from or edit any other checkout of the repo.'
    : ''

function handoff(role, extra, dir) {
  const checks =
    role === 'reviewer'
      ? `CHECKS: run it with: ${setup.run_it}. The orchestrator has run the full checks; don't re-run them.`
      : `CHECKS: while working: ${setup.targeted_check}\nAt the end, once: ${[setup.targeted_check, ...setup.quick_checks].join(' && ')}\n` +
        `The full checks (${setup.full_checks.join(' && ')}) run as their own step right after you; don't run them.`
  return [
    workIn(dir),
    `GOAL: ${setup.goal}`,
    `FILES: ${files}`,
    `CONSTRAINTS: ${constraints}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    notesBlock(),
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
      `BRIEF: (what the criteria step learned about this repo; read code only where it leaves the question open)\n${setup.brief}`,
      `ACCEPTANCE CRITERIA:\n${criteria}`,
      notesBlock(),
      setup.approved_differences.trim() ? `APPROVED DIFFERENCES: ${setup.approved_differences.trim()}` : '',
      `WHAT STOPPED IT:\n${stopped.summary}\n${stopped.findings.map(f => `- [${f.tag}] ${f.text}`).join('\n')}\n${stopped.open_questions}`,
      '',
      'Decide from the request first, then the standard or the existing code it points to. ' +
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

async function implementorCall(label, phaseName, extra, dir) {
  const result = await agent(handoff('implementor', extra, dir), { ...ROLES.implementor, label, phase: phaseName, schema: RESULT })
  ran.push(label)
  if (!result) note(`${label} returned nothing.`)
  else {
    history.push(`${label} (${result.status}): ${result.summary}`)
    if (result.files_touched.some(isTestFile)) testsTouched = true
  }
  return result
}

// One implementor call and the rulings it needs. A ruling resumes the same call:
// it was cut short by the criteria, not by the implementor.
async function implementOnce(label, phaseName, extra, dir) {
  let result = await implementorCall(label, phaseName, extra, dir)
  while (result && result.status === 'blocked' && rulings.length < MAX_RULINGS) {
    const ruling = await rule(phaseName, result)
    if (ruling === undefined) break
    result = await implementorCall(`${label} after ruling`, phaseName, [
      ...extra,
      `ORCHESTRATOR'S RULING: (this settles what stopped you; the criteria above already say so, and it overrides "don't edit" for the tests it names)\n${ruling}`,
    ], dir)
  }
  return result
}

// One implementor call on the main checkout; a fix round when it isn't the first.
// Undefined when no fix round is left.
async function implement(label, phaseName, extra) {
  if (implementorCalls > 0) {
    if (fixRounds >= MAX_FIX_ROUNDS) return undefined
    fixRounds += 1
    if (fixRounds === MAX_FIX_ROUNDS) log('This is the second fix round, the last one.')
  }
  implementorCalls += 1
  const result = await implementOnce(label, phaseName, extra)
  if (!result) return null
  if (result.status === 'blocked') {
    blocked = `${label}: ${result.summary} ${result.open_questions}`
    note(`The implementor is blocked: ${result.summary}`)
  }
  if (!testsTouched) note(`${label} changed no test files; the acceptance criteria require tests.`)
  return result
}

let checkRuns = 0
let green // the last tree of the main checkout that passed the checks
async function runChecks(phaseName, dir) {
  checkRuns += 1
  const result = await agent(
    [
      dir ? `Work in ${dir}, a separate checkout of this repo: cd there first and run everything below there.` : '',
      `From the ${dir ? 'checkout' : 'repo'} root, run each command below once, in order, and report each result. Edit no file.`,
      ...setup.full_checks.map(c => `- ${c}`),
      'For a failing command, quote only the failing lines, at most about 20.',
      'A test run can fail for reasons that are not this change: a machine under load, a test killed for memory, a failure already on the base commit. ' +
        'So for a failing test command, re-run only its failing test files, alone, once. For any that still fail, run them again on the base tree: ' +
        `\`p=$(mktemp) && git diff --binary ${base} "$(${SNAPSHOT})" > "$p" && git apply -R "$p" && { <the failing test files>; ` +
        'git apply "$p"; } ; rm -f "$p"` (it takes the change out, runs them, and puts the change back; run `git status --short` after to confirm). ' +
        'List under not_the_change the tests that passed alone or failed the same way on the base tree. The command passed if nothing else failed. ' +
        `Never set aside a test file this change added or edited (\`git diff --name-only ${base} "$(${SNAPSHOT})"\` lists them): ` +
        'a new test that fails under load is flaky, and that is the change\'s to fix, so it stays failing.',
      `Then run this and return its output as tree:\n${SNAPSHOT}`,
      `Return as changed_lines the insertions plus deletions that \`git diff --shortstat ${base} <that tree>\` prints.`,
      `Last, if ${steerFile} exists: return its whole text as steer_text, word for word; set steer_stop to true only if it asks the run to ` +
        `stop; then move it aside with \`mv "${steerFile}" "${steerFile}.read-${checkRuns}"\`. If it doesn't exist, steer_text is empty and steer_stop false.`,
    ]
      .filter(Boolean)
      .join('\n'),
    { ...RUNNER, label: `checks ${checkRuns}${dir ? ` (${dir.split('/').pop()})` : ''}`, phase: phaseName, schema: CHECK_RUN },
  )
  if (!result) return { passed: false, failing: 'the checks step returned nothing', tree: undefined, changed: 0 }
  for (const r of result.results) {
    if (r.not_the_change.trim()) note(`checks ${checkRuns}: set aside as not this change (${r.command}): ${r.not_the_change.trim()}`)
  }
  if (result.steer_text.trim()) {
    steering.push(result.steer_text.trim())
    note(`Note from the user, read at checks ${checkRuns}: ${result.steer_text.trim()}`)
  }
  if (result.steer_stop) {
    stopRequested = true
    note('The note asks the run to stop; it stops here.')
  }
  const failing = result.results
    .filter(r => !r.passed)
    .map(r => `${r.command}\n${r.failing_lines}`)
    .join('\n\n')
  history.push(`checks ${checkRuns}${dir ? ` in ${dir}` : ''}: ${failing === '' ? 'pass' : `fail: ${failing.slice(0, 300)}`}`)
  if (failing === '' && !dir) green = result.tree.trim()
  return { passed: failing === '', failing, tree: result.tree.trim(), changed: result.changed_lines }
}

// Checks, and failing checks back to the implementor while fix rounds are left.
async function checkAndFix(phaseName, first) {
  let checks = first || (await runChecks(phaseName))
  while (!checks.passed && !blocked && !stopRequested) {
    const fixed = await implement(`implementor fix ${fixRounds + 1}`, phaseName, [`FAILING CHECKS: (fix these)\n${checks.failing}`])
    if (fixed === undefined) break
    checks = await runChecks(phaseName)
  }
  return checks
}

// Put the main checkout back to an earlier snapshot.
async function restoreTree(tree, label, phaseName) {
  const done = await agent(
    [
      `Put the working tree back to tree ${tree}, which is how it was at an earlier step. Edit nothing else.`,
      `- Files added since: \`git diff --name-only --diff-filter=A ${tree} "$(${SNAPSHOT})"\`. Delete each.`,
      `- Every other changed file: \`git diff --name-only --diff-filter=a ${tree} "$(${SNAPSHOT})"\`, then ` +
        `\`git restore --source=${tree} --worktree -- <those paths>\`.`,
      `- Confirm \`${diffSince(tree)}\` prints nothing, then run this and return its output as tree:\n${SNAPSHOT}`,
    ].join('\n'),
    { ...RUNNER, label, phase: phaseName, schema: TREE },
  )
  if (!done || done.tree.trim() !== tree) note(`${label}: the tree did not come back to ${tree}; check \`${diffSince(tree)}\`.`)
}

// A blocked implementor can leave edits no check has seen. Check once, and if the
// checks fail, go back to the last tree that passed, so the run never hands over a
// failing tree without saying so.
async function finishBlocked(phaseName, extra) {
  const after = await runChecks(phaseName)
  let failing
  if (!after.passed && green) {
    note(`The blocked implementor left the checks failing, so its edits were undone; the tree is back to the last one that passed. What failed: ${after.failing.slice(0, 400)}`)
    await restoreTree(green, 'back to last passing tree', phaseName)
  } else if (!after.passed) failing = after.failing
  return await finish('blocked', { blocked, ...extra, failing_checks: failing, checks_passed: after.passed || Boolean(green) })
}

async function finish(outcome, extra) {
  const result = {
    for_the_main_conversation:
      'Relay this report to the user and stop. Edit no file and run no fix yourself, whatever the outcome and however small ' +
      'the fix looks: an edit here skips the tests-first build, the checks and the review. List what is open' +
      (question ? `, ask the user "${question}"` : '') +
      ', and offer another run of the workflow with the answer added to the request. For a question about why the run did ' +
      'something, read run_summary in this result.',
    outcome,
    fix_rounds: fixRounds,
    agents_ran: ran,
    project_file: setup.project_file,
    acceptance_criteria: criteria,
    notes_from_the_user: steering,
    triggered_checks: triggered,
    base_tree: base,
    diff_command: diffSince(base),
    rulings,
    question_for_the_user: question,
    notes,
    ...extra,
  }
  const open = ['failing_checks', 'open_blocking', 'open_final_read', 'minor']
    .filter(k => result[k] && result[k].length)
    .map(k => `## ${k.replace(/_/g, ' ')}\n\n${Array.isArray(result[k]) ? result[k].map(x => `- ${x}`).join('\n') : result[k]}`)
  const summary = [
    `# feature-flow-lite workflow run: ${outcome}`,
    '',
    `Request: ${request.trim()}`,
    '',
    `## Acceptance criteria\n\n${criteria}`,
    unchanged.length ? `## Unchanged behavior\n\n${unchanged.map(u => `- ${u}`).join('\n')}` : '',
    steering.length ? `## Notes from the user\n\n${steering.map(s => `- ${s}`).join('\n')}` : '',
    rulings.length ? `## Rulings\n\n${rulings.map(r => `- ${r}`).join('\n')}` : '',
    `## What ran\n\n${history.map(h => `- ${h}`).join('\n')}`,
    ...open,
    notes.length ? `## Notes\n\n${notes.map(n => `- ${n}`).join('\n')}` : '',
    `## The change\n\n\`${diffSince(base)}\``,
  ]
    .filter(Boolean)
    .join('\n\n')
  result.run_summary = summary
  return result
}

// ---- Build ---------------------------------------------------------------

// The first build `n` times over in parallel checkouts. Keeps the one that passes
// the checks with the fewest blocking review findings, applies it to the main
// checkout and returns its checks and review; undefined when it couldn't run.
async function buildInParallel(n) {
  const prep = await agent(
    [
      `From the repo root, make ${n} separate checkouts of the base state, for builds that run side by side:`,
      `- Run this as one command; it prints the checkouts' paths:`,
      `  \`c=$(git commit-tree ${base} $(git rev-parse -q --verify HEAD >/dev/null && echo -p HEAD) -m "feature-flow-lite base") &&\``,
      `  \`for i in ${Array.from({ length: n }, (_, i) => i + 1).join(' ')}; do d=$(mktemp -d)/build-$i && git worktree add -q --detach "$d" "$c" && echo "$d"; done\``,
      '- Make each one runnable the way the main checkout is. Install its dependencies the way the repo does, from the local cache where the ' +
        'tool allows (pnpm install --prefer-offline, npm ci --prefer-offline, yarn install --immutable, uv sync, bundle install --local, ' +
        'go mod download; nothing for a repo with no dependencies). Never copy or link a dependency folder (node_modules, .venv, vendor) ' +
        'from the main checkout. Copy any other ignored file the checks need (a local env file, a generated config) from the main checkout.',
      `- In each, run ${setup.targeted_check} on one existing test file to show it runs.`,
      'Return the checkouts\' absolute paths, in order, under dirs. ok is false if any step failed, with what failed under error.',
    ].join('\n'),
    { ...RUNNER, label: 'parallel checkouts', phase: 'Build', schema: WORKTREES },
  )
  const dirs = prep && prep.ok ? prep.dirs.map(d => d.trim()).filter(Boolean) : []
  const removeAll = async ds =>
    ds.length &&
    agent(
      `From the repo root, remove these build checkouts and their temporary folders, then confirm \`git worktree list\` no longer shows them:\n` +
        ds.map(d => `- \`git worktree remove --force "${d}" && rm -rf "$(dirname "${d}")"\``).join('\n') +
        '\n- `git worktree prune`\nReply "done".',
      { ...RUNNER, label: 'remove checkouts', phase: 'Build' },
    )
  if (dirs.length < 2) {
    note(`Parallel checkouts couldn't be made (${prep ? prep.error || 'fewer than two' : 'no answer'}); building once in the main checkout.`)
    await removeAll(dirs)
    return undefined
  }

  implementorCalls = 1
  const results = await parallel(dirs.map((d, i) => () => implementOnce(`implementor ${i + 1} of ${dirs.length}`, 'Build', [], d)))
  const builds = []
  for (const [i, d] of dirs.entries()) {
    const r = results[i]
    if (!r || r.status === 'blocked') continue
    if (stopRequested) break
    builds.push({ i, dir: d, result: r, checks: await runChecks('Build', d) })
  }
  if (builds.length === 0) {
    const stuck = results.find(r => r && r.status === 'blocked')
    blocked = stuck ? `implementor: ${stuck.summary} ${stuck.open_questions}` : 'every parallel build returned nothing'
    note(`No parallel build finished: ${blocked}`)
    await removeAll(dirs)
    return { checks: { passed: false, failing: blocked, tree: base, changed: 0 }, review: undefined }
  }

  const passing = builds.filter(b => b.checks.passed)
  if (passing.length > 1 && !stopRequested) {
    const reviews = await parallel(
      passing.map(b => () =>
        agent(handoff('reviewer', [`THE CHANGE: \`${diffSince(base)}\` (run it in your checkout)`], b.dir), {
          ...ROLES.reviewer,
          label: `reviewer, build ${b.i + 1}`,
          phase: 'Build',
          schema: RESULT,
        }),
      ),
    )
    passing.forEach((b, k) => {
      b.review = reviews[k]
      b.blocking = reviews[k] ? blockingOf(reviews[k]).length : Infinity
    })
    ran.push(...passing.map(() => 'reviewer'))
  }
  const pool = passing.length ? passing : builds
  pool.sort((a, b) => (a.blocking ?? 0) - (b.blocking ?? 0) || a.checks.changed - b.checks.changed || a.i - b.i)
  const pick = pool[0]
  const why = passing.length > 1
    ? `${passing.length} passed the checks; build ${pick.i + 1} had the fewest blocking review findings (${pool.map(b => `build ${b.i + 1}: ${b.blocking}`).join(', ')}), then the smallest diff.`
    : passing.length === 1
      ? `only build ${pick.i + 1} passed the checks.`
      : `none passed the checks; build ${pick.i + 1} goes on to the fix rounds.`
  note(`Parallel builds: kept build ${pick.i + 1} of ${dirs.length}: ${why}`)
  history.push(`kept build ${pick.i + 1}: ${why}`)
  if (pick.result.files_touched.some(isTestFile)) testsTouched = true
  else note(`Build ${pick.i + 1} changed no test files; the acceptance criteria require tests.`)

  const applied = await agent(
    [
      `Copy build ${pick.i + 1}'s change from its checkout, ${pick.dir}, into the main checkout (the current folder, the repo root). Edit nothing else.`,
      `1. In the main checkout, run the snapshot below. If it doesn't print ${base}, put the main checkout back first: delete the files ` +
        `\`git diff --name-only --diff-filter=A ${base} "$(${SNAPSHOT})"\` lists and run \`git restore --source=${base} --worktree -- <path>\` ` +
        `for each one \`git diff --name-only --diff-filter=a ${base} "$(${SNAPSHOT})"\` lists.`,
      `2. \`p=$(mktemp) && (cd "${pick.dir}" && git diff --binary ${base} "$(${SNAPSHOT})") > "$p" && git apply --whitespace=nowarn "$p"; rm -f "$p"\``,
      `3. Run the snapshot in the main checkout and return it as main_tree; run it in ${pick.dir} and return it as build_tree.`,
      `Snapshot:\n${SNAPSHOT}`,
    ].join('\n'),
    { ...RUNNER, label: `apply build ${pick.i + 1}`, phase: 'Build', schema: APPLIED },
  )
  await removeAll(dirs)
  if (!applied || applied.main_tree.trim() !== applied.build_tree.trim() || applied.main_tree.trim() !== pick.checks.tree) {
    note(`Applying build ${pick.i + 1} didn't reproduce its tree exactly${applied ? ` (${applied.did})` : ''}; the checks run again on the main checkout.`)
    return { checks: await checkAndFix('Build'), review: undefined }
  }
  if (!pick.checks.passed) return { checks: await checkAndFix('Build'), review: undefined }
  return { checks: pick.checks, review: pick.review }
}

phase('Build')
let checks
let firstReview
// A single build goes to the simplifier before any check run: the checks run once,
// on the simplified tree, and only if they fail does the simplifier's work come out.
let unchecked = false
const parallelBuild = CANDIDATES > 1 && setup.existing_codebase ? await buildInParallel(CANDIDATES) : undefined
if (parallelBuild) {
  checks = parallelBuild.checks
  firstReview = parallelBuild.review
} else {
  await implement('implementor', 'Build', [])
  if (blocked) return await finishBlocked('Build', {})
  unchecked = true
}
if (!unchecked) {
  if (blocked) return await finishBlocked('Build', {})
  if (stopRequested) return await finish('stopped by the user', { checks_passed: checks.passed })
  if (!checks.passed) return await finish('checks failing', { failing_checks: checks.failing })
}

// ---- Simplify ------------------------------------------------------------

phase('Simplify')
let beforeSimplify = checks && checks.tree
if (unchecked) {
  const snap = await agent(`Edit no file. Run this and return its output as tree:\n${SNAPSHOT}`, {
    ...RUNNER,
    label: 'snapshot before simplifier',
    phase: 'Simplify',
    schema: TREE,
  })
  beforeSimplify = snap ? snap.tree.trim() : undefined
}
const simplified = await agent(
  [
    `GOAL: ${setup.goal}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    notesBlock(),
    `The change is: ${diffSince(base)}`,
    `Targeted tests: ${setup.targeted_check}`,
  ]
    .filter(Boolean)
    .join('\n'),
  { ...ROLES.simplifier, label: 'simplifier', phase: 'Simplify', schema: RESULT },
)
ran.push('simplifier')
if (simplified) history.push(`simplifier: ${simplified.summary}`)
const simplerTouched = Boolean(simplified && simplified.files_touched.length > 0)
if (unchecked) {
  checks = await runChecks('Simplify')
  if (!checks.passed && simplerTouched && beforeSimplify && !stopRequested) {
    note("The checks failed after the simplifier, so its edits were undone and the checks run again on the implementor's tree.")
    await restoreTree(beforeSimplify, 'revert simplifier', 'Simplify')
    checks = await runChecks('Simplify')
  }
  if (!checks.passed && !stopRequested) checks = await checkAndFix('Build', checks)
  if (blocked) return await finishBlocked('Build', {})
  if (stopRequested) return await finish('stopped by the user', { checks_passed: checks.passed })
  if (!checks.passed) return await finish('checks failing', { failing_checks: checks.failing })
} else if (simplerTouched) {
  checks = await runChecks('Simplify')
  if (!checks.passed) {
    note('The simplifier broke the checks; its edits were reverted.')
    await restoreTree(beforeSimplify, 'revert simplifier', 'Simplify')
    checks = { passed: true, failing: '', tree: beforeSimplify, changed: checks.changed }
  }
}
if (stopRequested) return await finish('stopped by the user', { checks_passed: checks.passed })

// ---- Review --------------------------------------------------------------

phase('Review')
if (catalog.size > 0) {
  const titles = [...catalog.keys()]
  const picked = await agent(
    [
      `Read the change: \`${diffSince(base)}\`. Then read each check below and pick every one whose Trigger the diff matches. ` +
        "Usually 2 to 5 match; don't pick one that doesn't.",
      '',
      ...[...catalog.values()],
    ].join('\n'),
    {
      ...RUNNER,
      label: 'triggered checks',
      phase: 'Review',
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

// The first review: the kept parallel build's (made before the simplifier, which
// changes no behavior), or a fresh one.
let review = firstReview
if (!review) {
  review = await agent(handoff('reviewer', [`THE CHANGE: \`${diffSince(base)}\``]), {
    ...ROLES.reviewer,
    label: 'reviewer',
    phase: 'Review',
    schema: RESULT,
  })
  ran.push('reviewer')
}
let blocking = blockingOf(review)
if (review) history.push(`review: ${blocking.length} blocking: ${blocking.join(' | ').slice(0, 600)}`)

// The base comparison: what should not change, run before and after.
const compared = !setup.existing_codebase ? undefined : await agent(
  [
    'ROLE: base comparison. Another reviewer red-teams what the change adds. You check that what it should not change did not: ' +
      'the same probe gives the same result on the base tree and on the change.',
    `GOAL: ${setup.goal}`,
    `ACCEPTANCE CRITERIA: (the changes the request asks for)\n${criteria}`,
    notesBlock(),
    setup.approved_differences.trim() ? `APPROVED DIFFERENCES: ${setup.approved_differences.trim()}` : '',
    `BEHAVIOR THAT MUST STAY AS ON THE BASE COMMIT:\n${unchanged.length ? unchanged.map(u => `- ${u}`).join('\n') : '- (none listed)'}`,
    `Add what the code the change edits does today that the request doesn't ask to change: read \`${diffSince(base)}\` for the edited functions and their callers.`,
    `CHECKS: run it with: ${setup.run_it}; run one test file with: ${setup.targeted_check}. The full checks have passed; don't re-run them.`,
    '',
    'For each behavior, write the smallest probe that observes it, run it on the change, then on the base tree, and compare. To run on the base tree: ' +
      `\`p=$(mktemp) && git diff --binary ${base} "$(${SNAPSHOT})" > "$p" && git apply -R "$p" && { <run the probe>; git apply "$p"; } ; rm -f "$p"\`, ` +
      'then `git status --short` to confirm the change is back. Keep probe files out of that diff: outside the repo from `mktemp -d`, or, where the ' +
      'runner has to find them, created after taking the change out and named `zz_base_`; delete them before you finish.',
    'Report what changed. A probe whose result differs between the base tree and the change, where the criteria and approved differences ' +
      'don\'t ask for the difference, is [blocking]: give the probe, then "Base: <result>" and "Change: <result>". A difference the criteria ' +
      'or approved differences ask for is not a finding. Behavior that is new, with no counterpart on the base tree to compare, is not yours ' +
      'to judge (the other reviewer covers it): at most [minor]. Behavior that is the same is not a finding.',
  ]
    .filter(Boolean)
    .join('\n'),
  { ...ROLES.reviewer, label: 'base comparison', phase: 'Review', schema: RESULT },
)
if (setup.existing_codebase) ran.push('base comparison')
if (compared) {
  // Only a reproduced base/change difference blocks; anything else it marked
  // blocking (new behavior with nothing to compare) is reported as minor.
  const reproduced = f => /\bbase\b[^:]*:/i.test(f.text) && /\bchange\b[^:]*:/i.test(f.text)
  for (const f of compared.findings) if (f.tag === 'blocking' && !reproduced(f)) f.tag = 'minor'
  const moved = compared.findings.filter(f => f.tag === 'blocking').map(f => `(base comparison) ${f.text}`)
  history.push(`base comparison: ${moved.length} blocking${moved.length ? `: ${moved.join(' | ').slice(0, 600)}` : ''}`)
  blocking = [...blocking, ...moved]
}
const minor = () => [
  ...(review ? review.findings.filter(f => f.tag === 'minor').map(f => f.text) : []),
  ...(compared ? compared.findings.filter(f => f.tag === 'minor').map(f => `(base comparison) ${f.text}`) : []),
]

// The last fix round is kept for the final read: what the review loop leaves
// open goes to it together with the final read's findings.
while (blocking.length > 0 && !blocked && !stopRequested && fixRounds < MAX_FIX_ROUNDS - 1) {
  const before = checks.tree
  const fixed = await implement(`implementor fix ${fixRounds + 1}`, 'Review', [
    `REVIEWER'S BLOCKING FINDINGS: (the reviewers' own words; fix each one. A path under a temporary build-N checkout means the same file here.)\n${blocking.map(b => `- ${b}`).join('\n')}`,
    "Don't edit the acceptance criteria, the triggered checks, or a test the reviewer named.",
  ])
  if (fixed === undefined) break
  if (blocked) break
  checks = await checkAndFix('Review')
  if (!checks.passed) {
    // Back to green: the last tree that passed, with these findings open.
    note(`The fix rounds left the checks failing and none is left, so their edits were undone; the findings they were sent stay open. What failed: ${checks.failing.slice(0, 400)}`)
    await restoreTree(before, 'back to last passing tree', 'Review')
    checks = { passed: true, failing: '', tree: before, changed: 0 }
    break
  }
  if (stopRequested) break
  review = await agent(
    handoff('reviewer', [
      `ROUND 2: review only the hunks that changed: \`${diffSince(before)}\`. The whole change: \`${diffSince(base)}\`.`,
      `YOUR EARLIER BLOCKING FINDINGS: (re-run the probe behind each, on the base tree too for a base comparison one; say which now pass)\n${blocking.map(b => `- ${b}`).join('\n')}`,
      'One that still reproduces stays [blocking], however defensible the new behavior looks: only the acceptance criteria and the ' +
        'approved differences approve a difference from the base tree, and you are not the one to approve it.',
    ]),
    { ...ROLES.reviewer, label: `reviewer round ${fixRounds + 1}`, phase: 'Review', schema: RESULT },
  )
  ran.push('reviewer')
  blocking = blockingOf(review)
  if (review) history.push(`review round ${fixRounds + 1}: ${blocking.length} blocking: ${blocking.join(' | ').slice(0, 600)}`)
}
if (blocked) return await finishBlocked('Review', { open_blocking: blocking, minor: minor() })
if (stopRequested) return await finish('stopped by the user', { open_blocking: blocking, minor: minor(), checks_passed: checks.passed })

// ---- Final read ----------------------------------------------------------

phase('Final read')
const final = await agent(
  [
    'You are the orchestrator of a feature-flow-lite run, doing its final read. Edit no code or test.',
    `BRIEF: (what the criteria step learned about this repo; read code beyond the diff only where the diff needs it)\n${setup.brief}`,
    `Read the whole change as a maintainer reviewing it would: \`${diffSince(base)}\`.`,
    `FILES (the sibling is named here): ${files}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    notesBlock(),
    blocking.length ? `OPEN BLOCKING FINDINGS: (they go to the last fix round with yours; don't repeat them)\n${blocking.map(b => `- ${b}`).join('\n')}` : '',
    'Read it against the sibling and the hostile inputs. Under send_back, list what that maintainer would send back: a capability the sibling ' +
      "has that this lacks, a wrong edge case, a docs sentence the code doesn't back, an edit to an unrelated line. Leave out style nits. " +
      'Each item names the code change that fixes it; where the code falls short of the criteria or the sibling, ask for the code to do it, ' +
      'not for the docs or a docstring to stop claiming it.',
    'Then add to FEATURE_FLOW.md at the repo root one line per thing this run taught it (a check CI runs that it didn\'t list, a convention ' +
      'you caught here, a finding that will recur; a miss a diff can show and a probe can reproduce goes in the Reviewer checklist with its ' +
      'trigger), never removing a line the user wrote, and list the lines you added.',
  ]
    .filter(Boolean)
    .join('\n'),
  { label: 'final read', phase: 'Final read', schema: FINAL_READ },
)
ran.push('final read')
let sendBack = final ? final.send_back : []
if (final) history.push(`final read: ${sendBack.length} to send back${sendBack.length ? `: ${sendBack.join(' | ').slice(0, 600)}` : ''}`)
if ((sendBack.length > 0 || blocking.length > 0) && !stopRequested) {
  const before = checks.tree
  const fixed = await implement(`implementor fix ${fixRounds + 1}`, 'Final read', [
    blocking.length ? `REVIEWER'S BLOCKING FINDINGS: (still open; the reviewers' own words; fix each one)\n${blocking.map(b => `- ${b}`).join('\n')}` : '',
    sendBack.length ? `FINAL READ FINDINGS: (fix each one)\n${sendBack.map(s => `- ${s}`).join('\n')}` : '',
    "Don't edit the acceptance criteria, the triggered checks, or a test a reviewer named.",
  ].filter(Boolean))
  if (blocked) return await finishBlocked('Final read', { open_blocking: blocking, open_final_read: sendBack, minor: minor() })
  if (fixed !== undefined) {
    checks = await checkAndFix('Final read')
    if (checks.passed) {
      if (blocking.length) note(`Sent to the last fix round and not reviewed again: ${blocking.join(' | ').slice(0, 400)}`)
      sendBack = []
      blocking = []
    } else {
      note(`The last fix round left the checks failing, so its edits were undone; the final read's findings stay open. What failed: ${checks.failing.slice(0, 400)}`)
      await restoreTree(before, 'back to last passing tree', 'Final read')
      checks = { passed: true, failing: '', tree: before, changed: 0 }
    }
  }
}

return await finish(blocked ? 'blocked' : checks.passed && blocking.length === 0 && sendBack.length === 0 ? 'done' : 'open findings', {
  blocked,
  failing_checks: checks.passed ? undefined : checks.failing,
  open_blocking: blocking,
  open_final_read: sendBack,
  minor: minor(),
  project_file_lines_added: final ? final.project_file_lines_added : [],
  checks_passed: checks.passed,
})
