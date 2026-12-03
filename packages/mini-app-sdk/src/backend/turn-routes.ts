import type { Context } from 'hono'

import type { TableRef } from './agent-turn'
import { jsonError, type MiniAppRouteContext } from './http'

/**
 * A game view's route answer. The table is the project the board belongs to: the view names it as
 * `?projectId=`, and the host resolves it into `c.env.projectId` — a request outside any project
 * arrives with `''` and is refused (404 `missing`) before any game is touched. Every action answers with the NEW game (through `view`, when the
 * stored game holds what the person may not see), so the board shows its result at once. A move
 * the rules refuse answers 409 with the rules' own sentence; anything else is a game that could
 * not be saved.
 */
export function tableAnswer<G, V = G>(options: {
  missing: { code: string; message: string }
  refused: { error: abstract new (...args: never[]) => Error; code: string }
  view?: (game: G) => V
}) {
  const view = options.view ?? ((game: G) => game as unknown as V)
  return async (c: Context<MiniAppRouteContext>, action: (table: TableRef) => Promise<G>) => {
    const projectId = c.env.projectId
    if (!projectId) return jsonError(c, 404, options.missing.code, options.missing.message)
    try {
      return c.json(view(await action({ userId: c.env.userId, projectId })) as object)
    } catch (error) {
      if (error instanceof options.refused.error)
        return jsonError(c, 409, options.refused.code, error.message)
      return jsonError(c, 503, 'game_unavailable', 'The game could not be saved. Try again.')
    }
  }
}
