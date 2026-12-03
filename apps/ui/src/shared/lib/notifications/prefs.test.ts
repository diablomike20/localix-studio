import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

const KEY = 'localix_notification_prefs_v1'

class MemoryStorage implements Storage {
  private values = new Map<string, string>()
  get length() {
    return this.values.size
  }
  clear() {
    this.values.clear()
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
}

// The global as it was, put back exactly: a test that left `localStorage` read-only broke the next
// file to assign it.
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: new MemoryStorage(),
  })
})

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else delete (globalThis as { localStorage?: unknown }).localStorage
})

async function freshPrefs() {
  return import(`./prefs?test=${Math.random()}`)
}

describe('notification preferences persistence', () => {
  it('persists the condition in the existing key', async () => {
    const { useNotificationPrefs } = await freshPrefs()
    useNotificationPrefs.getState().setCondition('always')

    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      schemaVersion: 2,
      condition: 'always',
    })
  })

  it('loads a stored copy that still carries fields it no longer has', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schemaVersion: 2, condition: 'off', terminalMethod: 'bel' }),
    )
    const { notificationPreferences } = await freshPrefs()
    expect(notificationPreferences()).toEqual({ condition: 'off' })
  })
})
