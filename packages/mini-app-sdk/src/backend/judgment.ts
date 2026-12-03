import type { MiniAppContext } from './context'
import type { MiniAppWakeOutcome } from './host-services'

/**
 * JUDGMENT — how a mini app asks for something to be understood: a turn of the project's chat
 * agent. A mini app keeps state and shows it; understanding belongs to the agent beside it, and the
 * host has no model of its own to ask instead. The helper answers instead of throwing when the host
 * cannot wake a chat, so the app's own deterministic path always runs.
 */

/** Whose turn the agent takes: the host's user and the project whose chat answers (`c.env`). */
export interface JudgmentScope {
  userId: string
  projectId: string
}

/**
 * Start a turn of the project's chat agent: `message` says what happened, `tools` are the app's own tools it
 * answers with. For events the agent did not cause (a click, a timer) — never from the app's own
 * tool, whose call would wake the agent again. Answers `missed` when this load cannot wake a chat.
 */
export async function askAgent(
  ctx: Pick<MiniAppContext, 'host'>,
  request: JudgmentScope & { message: string; tools?: readonly string[]; key?: string },
): Promise<MiniAppWakeOutcome> {
  const wake = ctx.host?.wake
  if (!wake) return { status: 'missed', reason: 'This app cannot wake a chat here.' }
  return wake(request)
}
