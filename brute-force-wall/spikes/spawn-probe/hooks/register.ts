import type { EngineInterface, Register } from 'claude-code'

// Phase 0 spike 4. Every subagent spawn is forced onto Haiku, a spawn whose
// description contains DENYME is refused, and each spawn and report is logged
// as one JSON line to $BFW_SPIKE_LOG so the run can be graded afterwards.
export const register: Register = on => {
  on('agent.spawn', async ($, e, next) => {
    if (e.description.includes('DENYME')) {
      await log($, { event: 'spawn', action: 'deny', description: e.description, asked: e.model ?? null })
      return { deny: 'bfw-spawn-probe: refused (spike)' }
    }
    const ran = await next({ ...e, model: 'haiku' })
    await log($, { event: 'spawn', action: 'haiku', description: e.description, asked: e.model ?? null, type: e.subagentType, parent: e.parentModel, result: ran })
    return ran
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'bfw-spawn-probe: guard failed' }))

  on('agent.report', async ($, e, next) => {
    const ran = await next(e)
    await log($, { event: 'report', keys: Object.keys(e) })
    return ran
  })
}

async function log($: EngineInterface, row: unknown): Promise<void> {
  const path = await $.env.get('BFW_SPIKE_LOG')
  if (!path) return
  await $.process.run(['sh', '-c', 'printf "%s\\n" "$1" >> "$2"', 'sh', JSON.stringify(row), path])
}
