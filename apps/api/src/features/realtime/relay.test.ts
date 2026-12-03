import { describe, expect, test } from 'bun:test'

import { __resetCapabilityRevision, capabilityRevision } from '../capabilities/revision'
import { createRelay, RELAY_TOPICS } from './relay'

describe('the relay', () => {
  test('every kind with topics pokes them, for the notice’s user', async () => {
    type Topics = { resources: readonly string[]; resync?: readonly string[] }
    const kinds = Object.entries(RELAY_TOPICS) as [string, Topics | 'ignore'][]
    for (const [kind, topics] of kinds) {
      if (topics === 'ignore') continue
      const published: Array<[string, string[]]> = []
      const relay = createRelay({
        defaultUserId: 'owner',
        publish: (userId, resources) => void published.push([userId, resources]),
      })
      const handler = (relay.handlers as Record<string, unknown>)[kind] as (c: unknown) => void
      __resetCapabilityRevision(0)
      handler({ entity: kind, op: 'upserted', ref: { userId: 'u1', id: 'x' } })
      handler({ entity: kind, op: 'resync' })
      expect(published).toEqual([
        ['u1', [...topics.resources]],
        ['owner', [...(topics.resync ?? topics.resources)]],
      ])
      expect(capabilityRevision()).toBe('bumpsCapabilities' in topics ? 2 : 0)
    }
  })

  // A mini app is switched on or off by a rule (`mini-app:<name>`), and the Store shows the
  // switch: a Store left on the old state offered "Enable" for an app that was already on.
  test('a rule write redraws the Store as well as the capabilities', () => {
    const published: string[][] = []
    const relay = createRelay({
      defaultUserId: 'owner',
      publish: (_userId, resources) => void published.push(resources),
    })
    const handler = (relay.handlers as Record<string, (change: unknown) => void>)[
      'capability.rule'
    ]!
    handler({ entity: 'capability.rule', op: 'upserted', ref: { userId: 'u1', id: 'x' } })
    expect(published).toEqual([['capabilities', 'store']])
  })
})
