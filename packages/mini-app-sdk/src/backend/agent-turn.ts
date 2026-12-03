import type { AgentWait } from '../agent-wait'
import type { MiniAppWakeOutcome, MiniAppWakeRequest } from './host-services'

/** `ctx.host.wake` — present on the backend load, where a view's routes live. */
export type Wake = (request: MiniAppWakeRequest) => Promise<MiniAppWakeOutcome>

/**
 * Whose table: the host's user and the project a board belongs to, one game per project. In a route
 * both come from `c.env`; in a tool, the project is the calling chat's (`context.project.id`).
 */
export interface TableRef {
  userId: string
  projectId: string
}

/**
 * Wake the project's chat for the agent's turn and say what the view should show: `thinking` when
 * the chat will take it, else `unreachable` with the reason — including when this load has no
 * `wake` at all. Never throws for an undelivered wake; the caller records the answer.
 */
export async function askAgentForTurn(
  wake: Wake | undefined,
  table: TableRef,
  turn: { message: string; tools: string[]; key: string },
  now: string,
): Promise<AgentWait> {
  if (!wake) return { since: now, status: 'unreachable', reason: 'This app cannot wake a chat.' }
  const outcome = await wake({ userId: table.userId, projectId: table.projectId, ...turn })
  if (outcome.status === 'delivered') return { since: now, status: 'thinking' }
  return { since: now, status: 'unreachable', reason: outcome.reason }
}
