import type { MiniAppProblem } from '@localixai/mini-app-sdk/backend'
import { recordMiniAppProblem } from '../notifications/conditions/mini-apps'

/** What `makeContext` binds `ctx.reportProblem` to: see {@link miniAppProblemReporter}. */
export type MiniAppProblemReporter = (miniAppName: string, problem: MiniAppProblem) => void

/**
 * THE binding of `ctx.reportProblem` for every load that runs mini app code: the problem is
 * recorded as a standing Event Center condition, as the context's user, so a backend whose
 * `register` found a broken config can say so with no chat watching.
 *
 * Mini app inspection passes no reporter on purpose: reading a roster for Settings must not file
 * problems. The contract is fire-and-forget, so a failing record never reaches the app.
 */
export function miniAppProblemReporter(userId: string): MiniAppProblemReporter {
  return (app, problem) => {
    try {
      recordMiniAppProblem(userId, app, problem)
    } catch {
      /* a failed report must not fail the code that made it */
    }
  }
}
