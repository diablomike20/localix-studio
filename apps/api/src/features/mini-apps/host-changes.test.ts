import { describe, expect, test } from 'bun:test'
import { CORE_REFS } from '../changes/core-entities'
import { miniAppHostsConsumer } from './host-changes'

/** Calls every handler the consumer holds with a minimal change of that kind. */
function fire(kind: string) {
  let refreshes = 0
  const handlers = miniAppHostsConsumer(() => refreshes++) as Record<string, unknown>
  const handler = handlers[kind]
  if (typeof handler === 'function') handler({ op: 'updated', ref: {} })
  return refreshes
}

describe('the mini app hosts follow the core feed', () => {
  test('a mini app installed or removed, a rule that turns one on or off, or a project re-converge them', () => {
    expect(fire('mini-app')).toBe(1)
    expect(fire('capability.rule')).toBe(1)
    expect(fire('project')).toBe(1)
  })

  test('every other kind leaves the running backends alone', () => {
    const others = Object.keys(CORE_REFS).filter(
      (kind) => !['mini-app', 'capability.rule', 'project'].includes(kind),
    )
    expect(others.length).toBeGreaterThan(0)
    for (const kind of others) expect(fire(kind)).toBe(0)
  })

  test('it names every kind the feed records, so a new kind is a decision here', () => {
    expect(Object.keys(miniAppHostsConsumer(() => {})).sort()).toEqual(
      Object.keys(CORE_REFS).sort(),
    )
  })
})
