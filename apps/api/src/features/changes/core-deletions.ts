/**
 * The core's deletions as a mini app hears them (`host.changes.followCoreDeletions`): a read-only
 * consumer on the core stream that hands on the projects that are gone (their refs only) and
 * ignores everything else. Chats are localixd's sessions now and never reach the core's stream.
 */
import type { CoreDeletion } from '@localixai/mini-app-sdk/backend'
import type { ConsumerHandlers } from '@localixai/change-feed'
import type { CoreCascades, CoreChangeFeed, CoreRefs } from './core-entities'

type Handler = (deletion: CoreDeletion) => Promise<void> | void

export function coreDeletionHandlers(handler: Handler): ConsumerHandlers<CoreRefs, CoreCascades> {
  return {
    project: async (change) => {
      if (change.op === 'deleted') await handler({ entity: 'project', ref: change.ref })
    },
    'mini-app': 'ignore',
    'mini-app.marketplace': 'ignore',
    'mini-app.updates': 'ignore',
    'capability.rule': 'ignore',
    'user.profile': 'ignore',
    secret: 'ignore',
    'system.toggle': 'ignore',
  }
}

/** One mini app's core consumers, named `mini-app:<app>:<consumer>`; a re-subscribe replaces. */
export function createCoreDeletionFollower(deps: { core: CoreChangeFeed }) {
  const running = new Map<string, () => Promise<void>>()
  return async (miniAppName: string, consumer: string, handler: Handler) => {
    const name = `mini-app:${miniAppName}:${consumer}`
    await running.get(name)?.()
    const started = await deps.core.subscribe(name, coreDeletionHandlers(handler), {
      kind: 'reactor',
    })
    const stop = async () => {
      if (running.get(name) !== stop) return
      running.delete(name)
      await started.stop()
    }
    running.set(name, stop)
    return stop
  }
}
