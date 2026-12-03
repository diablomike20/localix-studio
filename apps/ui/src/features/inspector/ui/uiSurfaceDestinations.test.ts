import { describe, expect, test } from 'bun:test'
import quickOpen from './QuickOpen.surface'
import problems from './ProblemsTab.surface'

describe('addressable UI surface destinations', () => {
  test('keeps overlay contents opaque while forwarding validated seed arguments', () => {
    expect(quickOpen.effect).toBe('read')
    expect(quickOpen.resolve({ query: 'src/main' })).toEqual({
      kind: 'overlay',
      overlayId: 'quick-open',
      params: { query: 'src/main' },
    })
  })

  test('opens read-only app views through the generic work-item target', () => {
    expect(problems.resolve({})).toEqual({
      kind: 'work-item',
      workKind: 'problems',
      id: 'problems',
      title: 'Problems',
    })
  })
})
