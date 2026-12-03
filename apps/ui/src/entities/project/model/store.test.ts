import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import { getProjectMru } from '@/shared/lib/projectMru'
import { useProjectStore } from './store'

let stored: Map<string, string>
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

beforeEach(() => {
  stored = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    },
  })
})
afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else delete (globalThis as { localStorage?: unknown }).localStorage
})

describe('switching projects', () => {
  it('puts the project switched to first in the switcher, so the recent ones come up first', () => {
    useProjectStore.getState().selectProject('PRJ-2')
    useProjectStore.getState().selectProject('PRJ-5')
    useProjectStore.getState().selectProject('PRJ-2')
    expect(getProjectMru()).toEqual(['PRJ-2', 'PRJ-5'])
    useProjectStore.getState().selectProject(null)
    expect(getProjectMru()).toEqual(['PRJ-2', 'PRJ-5'])
  })
})
