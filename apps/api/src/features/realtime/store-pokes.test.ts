import { describe, expect, test } from 'bun:test'
import type { RealtimeResource } from './resources'
import { startStorePokes } from './store-pokes'

function signal() {
  const listeners = new Set<() => void>()
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    fire: () => {
      for (const listener of listeners) listener()
    },
    count: () => listeners.size,
  }
}

describe('store pokes', () => {
  test('an indexed listing change pokes store; a source change pokes store-sources', () => {
    const listings = signal()
    const sources = signal()
    const sent: Array<[string, RealtimeResource[]]> = []
    startStorePokes({
      store: { subscribe: listings.subscribe, subscribeSources: sources.subscribe },
      userId: 'u1',
      publish: (userId, resources) => sent.push([userId, resources]),
    })
    listings.fire()
    sources.fire()
    expect(sent).toEqual([
      ['u1', ['store']],
      ['u1', ['store-sources']],
    ])
  })

  test('stopping unsubscribes from both signals', () => {
    const listings = signal()
    const sources = signal()
    const stop = startStorePokes({
      store: { subscribe: listings.subscribe, subscribeSources: sources.subscribe },
      userId: 'u1',
      publish: () => {},
    })
    stop()
    expect([listings.count(), sources.count()]).toEqual([0, 0])
  })
})
