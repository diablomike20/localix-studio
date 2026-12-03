import { ConflictError } from '../../lib/domain-errors'
import { CLAUDE_MISSING, outcomeOf, type RunClaude } from './cli'

/** The Store's refusal when there is no `claude` to run. */
export const missingError = () => new ConflictError('claude_code_missing', CLAUDE_MISSING)

/** Runs one Claude Code command in `cwd`; resolves when it is done, throws what it said. */
export type Act = (args: string[], cwd: string) => Promise<void>

/** One Claude Code command, with what it said turned into the Store's refusal (A7). */
export const createAct =
  (run: RunClaude): Act =>
  async (args, cwd) => {
    const said = outcomeOf(await run(args, { cwd }))
    if (said.ok) return
    if (said.missing) throw missingError()
    throw new ConflictError('plugin_command_failed', said.message)
  }
