/**
 * THE RELAY — the projector from core notices to client topics (P11: clients are poked, then
 * pull). A notice names what changed; the relay names the read models it invalidates and pokes
 * every surface of the user with `resources.changed`. The client re-reads from the owner.
 *
 * Each kind says its topics here, or why it has none: `satisfies` keeps the map whole, so a kind
 * added to the registry fails to compile until the relay answers for it. Every owner of a client
 * topic announces each of its changes, so the relay is the only path from a write to a poke.
 */
import type { ConsumerHandlers, EntityKind } from '@localixai/change-feed'

import { bumpCapabilityRevision } from '../capabilities/revision'
import type { CoreCascades, CoreRefs } from '../changes/core-entities'
import type { RealtimeResource } from './resources'

interface Topics {
  resources: readonly RealtimeResource[]
  /** The capability revision moves too (a rule write has already moved it itself). */
  bumpsCapabilities?: boolean
  /** What a `resync` of the kind invalidates, when less than a named change does. */
  resync?: readonly RealtimeResource[]
}

export const RELAY_TOPICS = {
  // A rule list replaced as a whole: what the capability snapshot shows, and the Store, where a
  // mini app's rule is its on/off switch. Its writer moved the revision already.
  'capability.rule': { resources: ['capabilities', 'store'] },
  // A project created, moved, renamed, deleted or restored: the project list.
  project: { resources: ['projects'] },
  'user.profile': { resources: ['profile'] },
  secret: { resources: ['vault'] },
  'system.toggle': { resources: ['system'] },
  // A mini app installed, updated, removed or reconfigured: the mini apps list, what it
  // contributes and the Store's listings.
  'mini-app': { resources: ['mini-apps', 'capabilities', 'store'], bumpsCapabilities: true },
  // The store's catalogs: their list and what the Store offers.
  'mini-app.marketplace': { resources: ['mini-app-marketplaces', 'store'] },
  'mini-app.updates': { resources: ['store'] },
} as const satisfies Record<EntityKind<CoreRefs>, Topics | 'ignore'>

export function createRelay(deps: {
  defaultUserId: string
  publish(userId: string, resources: RealtimeResource[]): void
}) {
  const handlers: Record<string, unknown> = {}
  for (const [kind, topics] of Object.entries(RELAY_TOPICS) as [string, Topics | 'ignore'][]) {
    handlers[kind] =
      topics === 'ignore'
        ? 'ignore'
        : (change: { op: string; ref?: { userId?: unknown } }) => {
            if (topics.bumpsCapabilities) bumpCapabilityRevision()
            const userId = change.ref?.userId
            const resources =
              change.op === 'resync' ? (topics.resync ?? topics.resources) : topics.resources
            deps.publish(typeof userId === 'string' ? userId : deps.defaultUserId, [...resources])
          }
  }
  return { handlers: handlers as ConsumerHandlers<CoreRefs, CoreCascades> }
}

/** A project change as the core feed records it. */
export interface ProjectChange {
  readonly op: string
  readonly ref?: { readonly id?: unknown; readonly userId?: unknown }
}

/** A consumer that runs `onProject` on every change to a project and ignores every other kind. */
export function projectChangesConsumer(onProject: (change: ProjectChange) => Promise<void>) {
  const handlers: Record<string, unknown> = {}
  for (const kind of Object.keys(RELAY_TOPICS)) {
    handlers[kind] = kind === 'project' ? (change: ProjectChange) => onProject(change) : 'ignore'
  }
  return handlers as ConsumerHandlers<CoreRefs, CoreCascades>
}
