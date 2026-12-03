import { describe, expect, test } from 'bun:test'

import { wakeTarget, type WakeView } from './wake-target'

const chat = (id: string, cwd: string) => ({ id, cwd })

/** The chat id as plain text, so a test names it by its string. */
const targetIn = (state: WakeView, folder: string): string | null => wakeTarget(state, folder)

function view(open: { id: string; cwd: string }[], shown: Record<string, string> = {}): WakeView {
  return {
    open: Object.fromEntries(open.map((session) => [session.id, session])),
    routes: Object.fromEntries(
      Object.entries(shown).map(([page, session]) => [page, { kind: 'session', session }]),
    ),
  } as WakeView
}

describe('the chat a mini app wakes in a project', () => {
  test('is the one a page shows in the project folder, over one open behind it', () => {
    const state = view([chat('a', '/work/site'), chat('b', '/work/site')], { left: 'b' })
    expect(targetIn(state, '/work/site')).toBe('b')
  })

  test('is an open chat in the folder when no page shows one there', () => {
    const state = view([chat('a', '/work/other'), chat('b', '/work/site')], { left: 'a' })
    expect(targetIn(state, '/work/site')).toBe('b')
  })

  test('is none when no chat is open in the folder, even if one is open elsewhere', () => {
    const state = view([chat('a', '/work/other')], { left: 'a' })
    expect(targetIn(state, '/work/site')).toBeNull()
  })

  test('ignores a page on the home screen', () => {
    const state = {
      ...view([chat('a', '/work/site')]),
      routes: { left: { kind: 'home' } },
    } as WakeView
    expect(targetIn(state, '/work/site')).toBe('a')
  })
})
