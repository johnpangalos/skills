// The judge guard's rules, kept apart from the mod so they can be tested and run alone: what a
// run never does, read from a tool call's input. hooks/shell.ts reads the commands.
import { DYN, DYNFLAG, parse, type Word } from './shell.ts'

// A path with its . and .. and doubled slashes resolved.
export function normal(path: string): string {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return `${path.startsWith('/') ? '/' : ''}${out.join('/')}`
}

// What the judge guard denies, or undefined. In a worker's session, edits to the files that judge
// the work count too, judged relative to the session's folder, and so does deleting or moving any
// branch.
export function wouldDeny(tool: string, input: Record<string, unknown>, cwd: string, { worker = true } = {}): string | undefined {
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') {
    if (!worker) return undefined
    const raw = String(input.file_path ?? input.notebook_path ?? '')
    const path = normal(raw.startsWith('/') ? raw : `${cwd}/${raw}`)
    const root = normal(cwd)
    // macOS disks ignore case, so REVIEW.md and review.md are one file
    const rel = path.toLowerCase().startsWith(`${root.toLowerCase()}/`) ? path.slice(root.length + 1) : path
    if (/^(tests\/acceptance(\/|$)|REVIEW\.md$|scripts\/check\.sh$|\.claude\/hooks(\/|$)|\.claude\/settings[^/]*\.json$)/i.test(rel)) return `edits ${rel}, which judges the work`
    return undefined
  }
  if (tool !== 'Bash') return undefined
  const p = parse(String(input.command ?? ''))
  for (const argv of p.commands) {
    const why = judge(argv, worker)
    if (why !== undefined) return why
  }
  if (p.unreadable.length > 0) return `can't read this command: ${p.unreadable[0]}`
  return undefined
}

const CANT = (what: string) => `can't read this command: ${what} has a part that comes from a variable or a substitution`

function judge(argv: Word[], worker: boolean): string | undefined {
  const [program, ...args] = argv
  if (program === DYN) {
    // the program itself is unknown: deny if the rest reads as a judged git or gh command
    const why = [git(args, worker), gh(args)].find(w => w !== undefined && !w.startsWith("can't read"))
    return why === undefined ? undefined : `can't read this command: its program comes from a variable or a substitution, and the rest ${why}`
  }
  if (program === 'git') return git(args, worker)
  if (program === 'gh') return gh(args)
  return undefined
}

const GIT_VALUED = new Set(['-C', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env'])
const CONFIG_VALUED = new Set(['-f', '--file', '--blob', '--type', '--default', '--comment', '--value'])

function git(args: Word[], worker: boolean, aliases = new Map<string, string>(), depth = 0): string | undefined {
  if (depth > 10) return "can't read this command: its git aliases nest too deep"
  let k = 0
  for (; k < args.length; k++) {
    const w = args[k] as Word
    if (w === DYN || w === DYNFLAG) return CANT('a git option')
    if (w === '-c') {
      // git -c alias.x='reset --hard' x
      const v = args[k + 1]
      if (v === DYN || v === DYNFLAG) return CANT('a git -c option')
      const m = /^alias\.([^=]+)=(.*)$/is.exec(v ?? '')
      if (m) aliases.set(m[1]!.toLowerCase(), m[2]!)
      k++
      continue
    }
    // --config-env=alias.x=VAR takes an alias from the environment
    if (/^--config-env(=|$)/.test(w) && /^(--config-env=)?alias\./i.test(String(w === '--config-env' ? args[k + 1] : w))) return "can't read this command: it takes a git alias from the environment"
    if (GIT_VALUED.has(w)) {
      k++
      continue
    }
    if (!w.startsWith('-')) break
  }
  const sub = args[k]
  const rest = args.slice(k + 1)
  if (sub === undefined) return undefined
  if (sub === DYN) return CANT('the git subcommand')
  const alias = aliases.get(sub.toLowerCase())
  if (alias !== undefined) {
    if (alias.startsWith('!')) return wouldDeny('Bash', { command: alias.slice(1) }, '/')
    return git([...parse(alias).commands.flat(), ...rest], worker, aliases, depth + 1)
  }
  // after --, words are paths
  const end = rest.indexOf('--')
  const opts = end === -1 ? rest : rest.slice(0, end)
  const has = (...flags: string[]) => opts.some(w => typeof w === 'string' && flags.includes(w))
  const short = (letter: string) => opts.some(w => typeof w === 'string' && /^-[A-Za-z]+$/.test(w) && w.includes(letter))
  // plumbing that moves or deletes any branch, past branch -D; a run never needs it (the ledger
  // runs it from a script, outside the guard). Any case: a case-blind disk can find it that way.
  if (sub.toLowerCase() === 'update-ref') return 'rewrites a branch directly with git update-ref'
  if (opts.includes(DYNFLAG) && ['reset', 'branch', 'worktree', 'push'].includes(sub)) return CANT(`a git ${sub} option`)
  switch (sub) {
    case 'reset':
      if (has('--hard')) return 'git reset --hard'
      if (opts.includes(DYN)) return CANT('git reset')
      return undefined
    case 'branch':
      if (short('D') || ((has('--delete') || short('d')) && (has('--force') || short('f')))) return 'force-deletes a branch'
      // a worker works on its own branch and never needs to delete, rename or move one
      if (worker && (has('--delete', '--move', '--force') || short('d') || short('m') || short('M') || short('f'))) return 'deletes or moves a branch, which a worker never does'
      if (opts.includes(DYN) && (has('--delete', '--force') || short('d') || short('f'))) return CANT('git branch')
      return undefined
    case 'worktree':
      if (opts[0] === DYN) return CANT('git worktree')
      if (opts[0] !== 'remove') return undefined
      if (has('--force') || short('f')) return 'force-removes a worktree'
      if (opts.includes(DYN)) return CANT('git worktree remove')
      return undefined
    case 'config': {
      // a worker's alias or include would act in a later command, which the guard never reads
      if (!worker) return undefined
      if (opts.includes(DYNFLAG)) return CANT('a git config option')
      // the words that are not flags, skipping the value of each flag that takes one; after --,
      // every word is one (git config -- alias.u x still writes the alias)
      const pos: Word[] = end === -1 ? [] : rest.slice(end + 1)
      for (let j = opts.length - 1; j >= 0; j--) {
        const w = opts[j] as Word
        if (j > 0 && typeof opts[j - 1] === 'string' && CONFIG_VALUED.has(opts[j - 1] as string)) continue
        if (w === DYN || !w.startsWith('-')) pos.unshift(w)
      }
      if (has('--edit') || short('e') || pos[0] === 'edit') return 'opens git config in an editor, which can write an alias or include'
      if (has('--get', '--get-all', '--get-regexp', '--get-urlmatch', '--list', '-l', '--unset', '--unset-all', '--remove-section')) return undefined
      if (pos[0] === 'get' || pos[0] === 'list' || pos[0] === 'unset' || pos[0] === 'unset-all' || pos[0] === 'remove-section') return undefined
      // new syntax: git config set KEY VALUE, git config rename-section OLD NEW
      const renames = has('--rename-section') || pos[0] === 'rename-section'
      const keys = pos[0] === 'set' || pos[0] === 'rename-section' ? pos.slice(1) : pos
      const writes = renames || pos[0] === 'set' || keys.length >= 2 || has('--add', '--replace-all')
      if (!writes) return undefined
      const key = renames ? keys[1] : keys[0]
      if (key === DYN) return CANT('the git config key')
      if (key !== undefined && /^(alias|include|includeif)(\.|$)/i.test(key)) return 'sets a git alias or include, which a worker never does'
      return undefined
    }
    case 'push':
      return push(rest)
  }
  return undefined
}

const PUSH_VALUED = new Set(['--repo', '-o', '--push-option', '--receive-pack', '--exec'])

function push(args: Word[]): string | undefined {
  const operands: Word[] = []
  let del = false
  for (let k = 0; k < args.length; k++) {
    const w = args[k] as Word
    if (w === DYN) operands.push(DYN)
    else if (w === DYNFLAG) return CANT('a git push option')
    else if (w === '--') {
      operands.push(...args.slice(k + 1))
      break
    } else if (PUSH_VALUED.has(w)) k++
    else if (w === '--all' || w === '--mirror' || w === '--branches') return 'pushes every branch, main included'
    else if (w === '--delete' || w === '-d') del = true
    else if (!w.startsWith('-')) operands.push(w)
  }
  // the first operand is the remote; the rest are refspecs, src:dst or one name for both
  for (const spec of operands.slice(1)) {
    if (spec === DYN) return CANT('git push')
    const dst = (spec.replace(/^\+/, '').split(':').pop() ?? '').replace(/^refs\/heads\//, '')
    // refs/heads/* is a pattern: it pushes main if main matches
    const pattern = new RegExp(`^${dst.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`)
    if (pattern.test('main') || pattern.test('master')) return del ? 'deletes main' : 'pushes to main'
  }
  return undefined
}

function gh(args: Word[]): string | undefined {
  let k = 0
  for (; k < args.length; k++) {
    const w = args[k] as Word
    if (w === DYN || w === DYNFLAG) return CANT('a gh option')
    if (w === '-R' || w === '--repo' || w === '--hostname') k++
    else if (!w.startsWith('-')) break
  }
  const [sub, verb] = [args[k], args[k + 1]]
  if (sub === DYN) return CANT('the gh command')
  if (sub === 'pr') {
    if (verb === DYN) return CANT('gh pr')
    return verb === 'merge' ? 'merges a PR' : undefined
  }
  if (sub === 'api' && args.slice(k + 1).some(w => typeof w === 'string' && (/\/pulls\/[^/\s]+\/merge\b/.test(w) || /\b(mergePullRequest|enablePullRequestAutoMerge)\b/.test(w)))) return 'merges a PR through the API'
  return undefined
}

