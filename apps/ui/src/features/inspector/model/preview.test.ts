import { describe, expect, test } from 'bun:test'

import {
  recordPreview,
  activatePreview,
  closeTab,
  discardSessionPreviews,
  type PreviewMaps,
  type PreviewEntry,
} from './preview'
import { originOf } from '../../../shared/lib/url'

const empty: PreviewMaps = { previewByProject: {}, previewTabsByProject: {} }
const entry = (id: string, over: Partial<PreviewEntry> = {}): PreviewEntry => ({
  previewId: id,
  url: `http://${id}/`,
  version: 1,
  ...over,
})

describe('preview state transforms', () => {
  test('originOf returns the URL origin', () => {
    expect(originOf('http://localhost:5173/some/path?q=1')).toBe('http://localhost:5173')
    expect(originOf('not a url')).toBe('not a url')
  })

  test('a background open joins the strip without replacing the tab on screen', () => {
    const shown = recordPreview(empty, 'S', entry('a'))
    const next = recordPreview(shown, 'S', entry('b', { background: true }))
    expect(next.previewByProject.S?.previewId).toBe('a')
    expect(next.previewTabsByProject.S?.map((e) => e.previewId)).toEqual(['a', 'b'])
    expect(
      recordPreview(empty, 'S', entry('b', { background: true })).previewByProject.S,
    ).toMatchObject({ previewId: 'b' })
  })

  test('an agent reopening a tab keeps its pin and its engine', () => {
    const pinned = recordPreview(empty, 'S', entry('a', { pinned: true, nativePage: true }))
    const reopened = recordPreview(pinned, 'S', entry('a', { version: 2 }))
    expect(reopened.previewTabsByProject.S?.[0]).toMatchObject({ pinned: true, nativePage: true })
  })

  test('recordPreview opens, activates, and dedups by origin', () => {
    const a = recordPreview(empty, 'S', entry('a'))
    expect(a.previewTabsByProject.S.map((e) => e.previewId)).toEqual(['a'])
    expect(a.previewByProject.S.previewId).toBe('a')

    const b = recordPreview(a, 'S', entry('b'))
    expect(b.previewTabsByProject.S.map((e) => e.previewId)).toEqual(['a', 'b'])
    expect(b.previewByProject.S.previewId).toBe('b')

    // Re-opening 'a' updates in place (no duplicate) and becomes active.
    const a2 = recordPreview(b, 'S', entry('a', { version: 2 }))
    expect(a2.previewTabsByProject.S.map((e) => e.previewId)).toEqual(['a', 'b'])
    expect(a2.previewTabsByProject.S[0].version).toBe(2)
    expect(a2.previewByProject.S.previewId).toBe('a')
  })

  test('closeTab falls back to a neighbour, then clears active on the last close', () => {
    let m = recordPreview(
      recordPreview(recordPreview(empty, 'S', entry('a')), 'S', entry('b')),
      'S',
      entry('c'),
    )
    m = { ...m, previewByProject: activatePreview(m, 'S', 'b')! } // make 'b' active
    // close active 'b' → neighbour 'c' (the element shifted into b's index)
    const afterB = closeTab(m, 'S', 'b')!
    expect(afterB.previewTabsByProject.S.map((e) => e.previewId)).toEqual(['a', 'c'])
    expect(afterB.previewByProject.S.previewId).toBe('c')

    const m2 = { ...m, ...afterB }
    const afterC = closeTab(m2, 'S', 'c')!
    expect(afterC.previewByProject.S.previewId).toBe('a')
    const m3 = { ...m2, ...afterC }
    const afterA = closeTab(m3, 'S', 'a')!
    expect(afterA.previewTabsByProject.S).toHaveLength(0)
    expect(afterA.previewByProject.S).toBeUndefined()
  })

  test('closing a non-active tab leaves the active tab unchanged', () => {
    let m = recordPreview(
      recordPreview(recordPreview(empty, 'S', entry('a')), 'S', entry('b')),
      'S',
      entry('c'),
    )
    m = { ...m, previewByProject: activatePreview(m, 'S', 'c')! } // 'c' active
    const after = closeTab(m, 'S', 'a')! // close a non-active tab
    expect(after.previewTabsByProject.S.map((e) => e.previewId)).toEqual(['b', 'c'])
    expect(after.previewByProject.S.previewId).toBe('c') // active untouched
  })

  test('discarding a deleted session removes its persisted keys without touching another session', () => {
    const both = recordPreview(recordPreview(empty, 'S', entry('a')), 'T', entry('b'))
    const after = discardSessionPreviews(both, 'S')!

    expect(after.previewByProject.S).toBeUndefined()
    expect(after.previewTabsByProject.S).toBeUndefined()
    expect(after.previewByProject.T?.previewId).toBe('b')
    expect(after.previewTabsByProject.T?.map((value) => value.previewId)).toEqual(['b'])
  })

  test('activatePreview rejects unknown ids', () => {
    const m = recordPreview(empty, 'S', entry('a'))
    expect(activatePreview(m, 'S', 'a')!.S.previewId).toBe('a')
    expect(activatePreview(m, 'S', 'missing')).toBeNull()
  })
})
