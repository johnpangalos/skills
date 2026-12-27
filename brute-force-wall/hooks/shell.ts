// Reads a shell command far enough to judge what it runs: it splits commands where the shell
// does (; && || | & newlines, subshells, braces), groups words by quotes and backslashes, drops
// comments and redirections, and follows what runs other commands: $(…) and backticks, sh -c,
// eval, heredocs and pipes into a shell, xargs, find -exec, and wrappers like env, sudo and
// time. Text inside quotes is a word, never a command, unless a shell runs it.
//
// Each expansion ($x, ${x}, $(…), `…`, $'…') is held as a placeholder while reading, so a script
// that eval or sh -c runs keeps its literal parts. In the commands it returns, a word with any
// placeholder in it is DYN: its value is unknown here. A script it can't see at all (a pipe from
// curl into sh) is reported as unreadable.

export const DYN = null
// a word that starts with a literal - and has an expansion in it: an option whose value is unknown
export const DYNFLAG = '-\u0001'
export type Word = string | typeof DYN
export type Parsed = { commands: Word[][]; unreadable: string[] }

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'mksh', 'ash'])
const RESERVED = new Set(['!', '{', '}', 'if', 'then', 'elif', 'else', 'fi', 'do', 'done', 'while', 'until', 'case', 'esac', 'in'])
const MAX_DEPTH = 32
const X = '\u0001' // an unquoted expansion's placeholder: it may split into several words
const Q = '\u0002' // a quoted one's: one word
const HEREDOC = '\u0000heredoc' // a command's input, until its heredoc's body is read
const PS = '\u0003' // <(…): the word is a file that holds what the command inside writes

// A simple command as read: raw words (placeholders kept), and what feeds its input.
type Piece = { argv: string[]; stdin?: string; pipedFrom?: string[] }

export function parse(src: string, depth = 0): Parsed {
  const out: Parsed = { commands: [], unreadable: [] }
  if (depth > MAX_DEPTH) {
    out.unreadable.push('commands nested too deep')
    return out
  }
  for (const piece of split(src, out, depth)) expand(piece, out, depth)
  return out
}

const dyn = (w: string): boolean => w.includes(X) || w.includes(Q) || w.includes(PS)
const word = (w: string): Word => (!dyn(w) ? w : w.startsWith('-') ? DYNFLAG : DYN)
// git reads config, aliases included, from these
const gitEnv = (w: string): boolean => /^GIT_CONFIG_(PARAMETERS|COUNT|KEY_\d+|VALUE_\d+)=/.test(w)

// ---------- splitting ----------

function split(src: string, out: Parsed, depth: number): Piece[] {
  const pieces: Piece[] = []
  let argv: string[] = []
  let text = ''
  let inWord = false
  let redirect = false // the next word is a redirection's target
  let pipedFrom: string[] | undefined
  let stdin: string | undefined
  const heredocs: Array<{ delim: string; strip: boolean; quoted: boolean }> = []
  const sub = (inner: string) => {
    const p = parse(inner, depth + 1)
    out.commands.push(...p.commands)
    out.unreadable.push(...p.unreadable)
  }
  const endWord = () => {
    if (!inWord) return
    if (redirect) redirect = false
    else argv.push(text)
    text = ''
    inWord = false
  }
  const endCommand = (pipe = false) => {
    endWord()
    if (argv.length > 0) pieces.push({ argv, ...(stdin !== undefined ? { stdin } : {}), ...(pipedFrom ? { pipedFrom } : {}) })
    pipedFrom = pipe ? argv : undefined
    argv = []
    stdin = undefined
    redirect = false
  }
  let i = 0
  const n = src.length
  while (i < n) {
    const c = src[i]!
    if (c === '\n') {
      endCommand()
      i++
      // heredoc bodies start on the next line
      while (heredocs.length > 0) {
        const h = heredocs.shift()!
        let body = ''
        while (i < n) {
          const nl = src.indexOf('\n', i)
          const line = src.slice(i, nl === -1 ? n : nl).replace(/\r$/, '')
          i = nl === -1 ? n : nl + 1
          if ((h.strip ? line.replace(/^\t+/, '') : line) === h.delim) break
          body += `${line}\n`
        }
        // an unquoted delimiter: the body's $(…) and backticks run
        if (!h.quoted) subs(body, 0, body.length, sub)
        // the first command still waiting for its heredoc gets this body
        const waiting = pieces.find(p => p.stdin === HEREDOC)
        if (waiting !== undefined) waiting.stdin = body
      }
      continue
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      endWord()
      i++
      continue
    }
    if (c === '#' && !inWord) {
      while (i < n && src[i] !== '\n') i++
      continue
    }
    if (c === ';' || c === '(' || c === ')') {
      endCommand()
      i++
      continue
    }
    if (c === '&') {
      if (src[i + 1] === '>') {
        // &> and &>> redirect both streams
        endWord()
        i += src[i + 2] === '>' ? 3 : 2
        redirect = true
        continue
      }
      endCommand()
      i += src[i + 1] === '&' ? 2 : 1
      continue
    }
    if (c === '|') {
      if (src[i + 1] === '|') {
        endCommand()
        i += 2
      } else {
        endCommand(true)
        i += src[i + 1] === '&' ? 2 : 1
      }
      continue
    }
    if ((c === '<' || c === '>') && src[i + 1] === '(') {
      // <(…) and >(…): the command inside runs; the word names a pipe from or to it
      endWord()
      const end = closing(src, i + 1)
      const inner = src.slice(i + 2, Math.max(i + 2, end - 1))
      sub(inner)
      text = PS + encodeURIComponent(inner) + PS
      inWord = true
      i = end
      continue
    }
    if (c === '<' || c === '>') {
      // a word of digits right before is the file descriptor: 2>, 1>&2
      if (inWord && /^\d+$/.test(text)) {
        text = ''
        inWord = false
      } else endWord()
      if (src.startsWith('<<<', i)) {
        i += 3
        while (src[i] === ' ' || src[i] === '\t') i++
        const [w, j] = readWord(src, i, sub)
        i = j
        stdin = w
        continue
      }
      if (src.startsWith('<<', i)) {
        i += 2
        const strip = src[i] === '-'
        if (strip) i++
        while (src[i] === ' ' || src[i] === '\t') i++
        const [w, j] = readWord(src, i, sub, true)
        heredocs.push({ delim: w, strip, quoted: /['"\\]/.test(src.slice(i, j)) })
        i = j
        stdin = HEREDOC
        continue
      }
      i++
      while (src[i] === '>' || src[i] === '<' || src[i] === '|') i++
      if (src[i] === '&') {
        i++
        // >&2, >&- : a descriptor, not a file
        const m = /^(\d+|-)/.exec(src.slice(i))
        if (m) {
          i += m[0].length
          continue
        }
      }
      redirect = true
      continue
    }
    const [w, j] = readWord(src, i, sub)
    text += w
    inWord = true
    i = j
  }
  endCommand()
  // a heredoc with no body after it reads as an empty input
  for (const p of pieces) if (p.stdin === HEREDOC) p.stdin = ''
  return pieces
}

// Reads a word starting at i, up to a space or an operator, unquoting it; each expansion becomes
// a placeholder (none in plain mode, for a heredoc's delimiter). Returns it and where it stopped.
function readWord(src: string, i: number, sub: (inner: string) => void, plain = false): [string, number] {
  let text = ''
  const n = src.length
  while (i < n) {
    const c = src[i]!
    if (' \t\r\n;&|()<>'.includes(c)) break
    if (c === '\\') {
      if (src[i + 1] !== '\n') text += src[i + 1] ?? ''
      i += 2
      continue
    }
    if (c === "'") {
      const end = src.indexOf("'", i + 1)
      if (end === -1) return [`${text}${X}`, n]
      text += src.slice(i + 1, end)
      i = end + 1
      continue
    }
    if (c === '"') {
      i++
      while (i < n && src[i] !== '"') {
        const d = src[i]!
        if (d === '\\' && '$`"\\\n'.includes(src[i + 1] ?? '')) {
          if (src[i + 1] !== '\n') text += src[i + 1]
          i += 2
          continue
        }
        if ((d === '$' || d === '`') && !plain) {
          const j = expansion(src, i, sub)
          if (j !== undefined) {
            // "$@" and "${a[@]}" are as many words as they hold
            text += /^\$(@|\{@\}|\{[^}]*\[@\]\})$/.test(src.slice(i, j)) ? X : Q
            i = j
            continue
          }
        }
        text += d
        i++
      }
      if (i >= n) return [`${text}${X}`, n]
      i++
      continue
    }
    if ((c === '$' || c === '`') && !plain) {
      const j = expansion(src, i, sub)
      if (j !== undefined) {
        text += X
        i = j
        continue
      }
    }
    text += c
    i++
  }
  return [text, i]
}

// An expansion at i: $(…), $((…)), ${…}, $name, $'…', or `…`. Command substitutions are parsed
// for what they run. Returns where it ends, or undefined if there is none.
function expansion(src: string, i: number, sub: (inner: string) => void): number | undefined {
  if (src[i] === '`') {
    let j = i + 1
    while (j < src.length && src[j] !== '`') j += src[j] === '\\' ? 2 : 1
    sub(src.slice(i + 1, j).replace(/\\([`$\\])/g, '$1'))
    return Math.min(j + 1, src.length)
  }
  const next = src[i + 1]
  if (next === '(') {
    const end = closing(src, i + 1)
    // $((…)) is arithmetic, but a $(…) inside it still runs
    if (src[i + 2] === '(') subs(src, i + 3, end - 2, sub)
    else sub(src.slice(i + 2, end - 1))
    return end
  }
  if (next === '{') {
    // ${x:-…}, ${x/…/…}: the words inside are expanded too
    let level = 0
    let j = i + 1
    for (; j < src.length; j++) {
      const c = src[j]
      if (c === '\\') j++
      else if (c === '$' && src[j + 1] === '(') j = closing(src, j + 1) - 1
      else if (c === '`') {
        j++
        while (j < src.length && src[j] !== '`') j += src[j] === '\\' ? 2 : 1
      } else if (c === '{') level++
      else if (c === '}' && --level === 0) break
    }
    subs(src, i + 2, j, sub)
    return Math.min(j + 1, src.length)
  }
  if (next === "'") {
    // $'…' with C escapes: \x67 spells g, so its value isn't its text
    let j = i + 2
    while (j < src.length && src[j] !== "'") j += src[j] === '\\' ? 2 : 1
    return Math.min(j + 1, src.length)
  }
  const m = /^[A-Za-z_][A-Za-z0-9_]*|^[0-9@*#?$!-]/.exec(src.slice(i + 1))
  return m ? i + 1 + m[0].length : undefined
}

// Parses each $(…) and `…` in src[from, to) for what it runs, as in an unquoted heredoc's body.
function subs(src: string, from: number, to: number, sub: (inner: string) => void): void {
  for (let j = from; j < to; ) {
    const c = src[j]
    if (c === '\\') j += 2
    else if (c === '`' || (c === '$' && (src[j + 1] === '(' || src[j + 1] === '{'))) j = expansion(src, j, sub) ?? j + 1
    else j++
  }
}

// The index just past the ) that closes the ( at i, skipping quoted text and nested parens.
function closing(src: string, i: number): number {
  let level = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '\\') j++
    else if (c === "'") {
      const e = src.indexOf("'", j + 1)
      j = e === -1 ? src.length : e
    } else if (c === '"') {
      j++
      while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1
    } else if (c === '(') level++
    else if (c === ')' && --level === 0) return j + 1
  }
  return src.length
}

// ---------- what a command runs ----------

function expand(piece: Piece, out: Parsed, depth: number): void {
  let a = piece.argv
  // leading assignments and reserved words aren't the program; function and coproc name one
  for (;;) {
    const w = a[0]
    if (w === undefined) break
    if (gitEnv(w)) out.unreadable.push('sets git config through the environment')
    if (RESERVED.has(w) || /^[A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?\+?=/.test(w)) a = a.slice(1)
    else if (w === 'function' || (w === 'coproc' && a[2] === '{')) a = a.slice(2)
    else if (w === 'coproc') a = a.slice(1)
    else break
  }
  if (a.length === 0) return
  if (dyn(a[0]!)) {
    // "$prog" alone is one program run with no arguments; $cmd alone may be a whole command line
    if (a.length === 1 && a[0]!.includes(X)) out.unreadable.push('the whole command is an unquoted variable or substitution (quote it, or write the program out)')
    else out.commands.push(a.map(word))
    return
  }
  const name = a[0]!.split('/').pop()!.toLowerCase()
  const rest = a.slice(1)
  const run = (argv: string[]) => expand({ argv }, out, depth + 1)
  const script = (text: string) => {
    // the shell reads this text again: every expansion in it may split
    const p = parse(text.split(Q).join(X), depth + 1)
    out.commands.push(...p.commands)
    out.unreadable.push(...p.unreadable)
  }
  switch (name) {
    case 'env': {
      let k = 0
      while (k < rest.length) {
        const w = rest[k]!
        if (w === '-S' || w === '--split-string') return script(rest[k + 1] ?? '')
        if (w.startsWith('--split-string=')) return script(w.slice('--split-string='.length))
        if (gitEnv(w)) out.unreadable.push('sets git config through the environment')
        if (w === '-u' || w === '--unset' || w === '-C' || w === '--chdir') k += 2
        else if (w.startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(w)) k++
        else break
      }
      return run(rest.slice(k))
    }
    case 'command':
    case 'builtin':
      if (rest[0] === '-v' || rest[0] === '-V') return // only looks the name up
      return run(rest[0] === '-p' || rest[0] === '--' ? rest.slice(1) : rest)
    case 'nohup':
      return run(skipOptions(rest, new Set()))
    case 'export':
    case 'declare':
    case 'typeset':
    case 'local':
      if (rest.some(w => gitEnv(w))) out.unreadable.push('sets git config through the environment')
      return
    case '.':
    case 'source':
      return fromFile(rest[0])
    case 'exec':
      return run(rest[0] === '-c' || rest[0] === '-l' ? rest.slice(1) : rest)
    case 'time':
      return run(rest[0] === '-p' ? rest.slice(1) : rest)
    case 'nice':
      return run(skipOptions(rest, new Set(['-n', '--adjustment'])))
    case 'sudo':
    case 'doas':
      return run(skipOptions(rest, new Set(['-u', '-g', '-h', '-p', '-C', '-D', '-r', '-t', '-U', '-T', '--user', '--group'])))
    case 'timeout':
    case 'gtimeout':
      return run(skipOptions(rest, new Set(['-s', '-k', '--signal', '--kill-after'])).slice(1)) // the duration, then the command
    case 'stdbuf':
      return run(skipOptions(rest, new Set(['-i', '-o', '-e'])))
    case 'ionice':
      return run(skipOptions(rest, new Set(['-c', '-n', '-p', '-P', '-u', '--class', '--classdata'])))
    case 'arch':
      return run(skipOptions(rest, new Set(['-arch', '-e', '-d'])))
    case 'caffeinate':
      return run(skipOptions(rest, new Set(['-t', '-w'])))
    case 'xargs': {
      // -I R: each R in the command is replaced by what it reads
      let repl: string | undefined
      for (let k = 0; k < rest.length && rest[k]!.startsWith('-'); k++) {
        const w = rest[k]!
        if (w === '-I') repl = rest[k + 1]
        else if (w.startsWith('-I')) repl = w.slice(2)
        else if (w.startsWith('--replace=')) repl = w.slice('--replace='.length)
        else if (w === '-i' || w === '--replace') repl = '{}'
      }
      const cmd = skipOptions(rest, new Set(['-n', '-L', '-P', '-s', '-d', '-E', '-a', '-I', '--max-args', '--max-lines', '--max-procs', '--delimiter', '--arg-file']))
      if (cmd.length === 0) return
      // the arguments it reads from its input are unknown
      return run(repl ? cmd.map(w => w.split(repl).join(X)) : [...cmd, X])
    }
    case 'find':
      for (let k = 0; k < rest.length; k++) {
        if (rest[k] === '-exec' || rest[k] === '-execdir' || rest[k] === '-ok' || rest[k] === '-okdir') {
          const end = rest.findIndex((w, j) => j > k && (w === ';' || w === '+'))
          run(rest.slice(k + 1, end === -1 ? rest.length : end))
          k = end === -1 ? rest.length : end
        }
      }
      return
    case 'eval':
      return script(rest.join(' '))
    case 'watch':
      return script(skipOptions(rest, new Set(['-n', '-d', '--interval'])).join(' '))
  }
  if (SHELLS.has(name)) {
    let s = false // -s: the script is its input, and every operand an argument
    for (let k = 0; k < rest.length; k++) {
      const w = rest[k]!
      if (w === '-o' || w === '+o' || w === '-O' || w === '+O' || w === '--rcfile' || w === '--init-file') {
        k++
        continue
      }
      if (/^[-+][A-Za-z]+$/.test(w)) {
        if (w.startsWith('-') && w.includes('c')) return script(rest[k + 1] ?? '')
        if (w.startsWith('-') && w.includes('s')) s = true
        continue
      }
      if (s || w === '-') break
      if (w === '--') return k + 1 < rest.length ? fromFile(rest[k + 1]) : fromInput()
      if (w.startsWith('--')) continue
      return fromFile(w)
    }
    return fromInput()
  }
  out.commands.push([name, ...rest.map(word)])

  // A shell reads its script from its input: a heredoc, a here-string, or a pipe.
  function fromInput(): void {
    if (piece.stdin !== undefined) return script(piece.stdin)
    if (piece.pipedFrom !== undefined) fromProgram(piece.pipedFrom)
  }
  // A script file: its text isn't in the command, unless it is <(…) or the input.
  function fromFile(file: string | undefined): void {
    if (file === undefined) return
    if (file === '/dev/stdin' || file === '/dev/fd/0') return fromInput()
    const m = new RegExp(`^${PS}([^${PS}]*)${PS}$`).exec(file)
    if (m === null) return
    const pieces = split(decodeURIComponent(m[1]!), { commands: [], unreadable: [] }, depth + 1)
    const last = pieces[pieces.length - 1]
    if (last !== undefined) fromProgram(last.argv)
  }
  function fromProgram(argv: string[]): void {
    const text = echoed(argv)
    if (text === undefined) out.unreadable.push(`${name} runs a script written by a program it can't follow`)
    else script(text)
  }
}

// What echo or printf writes (placeholders kept), or undefined for any other program.
function echoed(argv: string[]): string | undefined {
  const name = argv[0]?.split('/').pop()
  const words = argv.slice(1)
  if (name === 'echo') return words.filter((w, k) => !(k === 0 && /^-[neE]+$/.test(w))).join(' ')
  if (name === 'printf') return (words[0] ?? '').replace(/\\n/g, '\n').replace(/%s/g, X)
  return undefined
}

// Skips options (and the values of those in valued) up to the first operand.
function skipOptions(argv: string[], valued: Set<string>): string[] {
  let k = 0
  while (k < argv.length) {
    const w = argv[k]!
    if (w === '--') return argv.slice(k + 1)
    if (dyn(w) || !w.startsWith('-') || w === '-') break
    k += valued.has(w) ? 2 : 1
  }
  return argv.slice(k)
}
