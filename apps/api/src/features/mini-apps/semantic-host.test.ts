import { describe, expect, it } from 'bun:test'
import type { SemanticSourceItem } from '@localixai/mini-app-sdk/backend'

import { createLexicalIndex, createMiniAppSemanticHost } from './semantic-host'

const item = (key: string, text: string, extra: Partial<SemanticSourceItem> = {}) => ({
  key,
  userId: 'u1',
  text,
  ...extra,
})

/** A mini app with one `cards` collection holding `items`, two to a page. */
function hostWith(items: SemanticSourceItem[], app = 'flash') {
  const index = createLexicalIndex()
  const semantic = createMiniAppSemanticHost(index, app)
  semantic.registerSource({
    collection: 'cards',
    version: 1,
    scan: async (cursor) => {
      const at = Number(cursor ?? 0)
      return { items: items.slice(at, at + 2), next: at + 2 < items.length ? String(at + 2) : null }
    },
    read: async (keys) => items.filter((entry) => keys.includes(entry.key)),
  })
  return { index, semantic }
}

describe('the mini app search index, by words', () => {
  it('finds the items holding the query words, best share first, across pages', async () => {
    const { semantic } = hostWith([
      item('a', 'The cell wall of plants'),
      item('b', 'Mitochondria are the powerhouse of the cell'),
      item('c', 'Photosynthesis in leaves'),
      item('d', 'Mitochondria divide'),
    ])
    const hits = await semantic.query('u1', 'cards', 'mitochondria cell')
    expect(hits.map((hit) => [hit.key, hit.cosine])).toEqual([
      ['b', 1],
      ['a', 0.5],
      ['d', 0.5],
    ])
    expect(hits.every((hit) => hit.z >= hit.gate)).toBe(true)
  })

  it("never answers one user's query with another user's items", async () => {
    const { semantic } = hostWith([item('a', 'shared words', { userId: 'u2' })])
    expect(await semantic.query('u1', 'cards', 'shared words')).toEqual([])
  })

  it('keeps to the scopes asked for', async () => {
    const { semantic } = hostWith([
      item('a', 'deploy notes', { scope: 'p1' }),
      item('b', 'deploy notes', { scope: 'global' }),
    ])
    const hits = await semantic.query('u1', 'cards', 'deploy', { scope: ['global'] })
    expect(hits.map((hit) => hit.key)).toEqual(['b'])
  })

  it("reads only the mini app's own collections", async () => {
    const { index } = hostWith([item('a', 'secret plans')], 'one')
    const other = createMiniAppSemanticHost(index, 'two')
    expect(await other.query('u1', 'cards', 'secret')).toEqual([])
  })

  it('ranks candidates by the share of the query they hold, and makes no vectors', async () => {
    const { semantic } = hostWith([])
    const ranking = await semantic.rank('red apple', [
      { key: 'x', text: 'green pear' },
      { key: 'y', text: 'a red apple' },
    ])
    expect(ranking?.ranked.map((entry) => entry.key)).toEqual(['y', 'x'])
    expect(await semantic.embed(['red'], { role: 'query' })).toBeNull()
  })

  it('refuses a collection name outside the grammar', () => {
    const { semantic } = hostWith([])
    expect(() =>
      semantic.registerSource({
        collection: 'Bad Name',
        version: 1,
        scan: async () => ({ items: [], next: null }),
        read: async () => [],
      }),
    ).toThrow('invalid semantic collection name')
  })
})
