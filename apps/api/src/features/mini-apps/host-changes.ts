import type { ConsumerHandlers } from '@localixai/change-feed'
import { CORE_REFS, type CoreCascades, type CoreRefs } from '../changes/core-entities'

/**
 * What the mini app hosts converge on: a mini app installed, updated or removed, a rule that
 * switches one on or off, or a project created, deleted or restored (its project mini apps).
 * Without it a mini app installed from the Store had no backend until the app restarted.
 */
const CONVERGE_ON: ReadonlySet<string> = new Set(['mini-app', 'capability.rule', 'project'])

export function miniAppHostsConsumer(
  refresh: () => void,
): ConsumerHandlers<CoreRefs, CoreCascades> {
  const handlers: Record<string, unknown> = {}
  for (const kind of Object.keys(CORE_REFS)) {
    handlers[kind] = CONVERGE_ON.has(kind) ? () => refresh() : 'ignore'
  }
  return handlers as ConsumerHandlers<CoreRefs, CoreCascades>
}
