import { afterEach, describe, expect, test } from 'bun:test'
import type { Listing, StoreProvider } from '@localixai/store'

import { fakeProvider, makeListing } from './testing/fake-provider'
import { makeStore } from './testing/store'

const actor = { userId: 'u1' }
let opened: ReturnType<typeof makeStore> | null = null
afterEach(async () => {
  await opened?.close()
  opened = null
})
const storeOf = (providers: StoreProvider[]) => (opened = makeStore(providers))
const ids = (listings: readonly Listing[]) => listings.map((listing) => listing.ref.id)

const from = (
  trust: 'localix' | 'official' | 'community',
  id: string,
  over: Partial<Listing> = {},
) =>
  makeListing({
    id,
    kind: 'plugin',
    displayName: 'Postgres tools',
    summary: 'Query and migrate a Postgres database',
    tags: ['database'],
    source: { id: trust, label: trust, trust },
    ...over,
  })

describe('searching the Store', () => {
  test('by words, Localix above official above community on a tie', async () => {
    const plugins = fakeProvider('plugin', [
      from('community', 'pg@community'),
      from('official', 'pg@official'),
      from('localix', 'pg@localix'),
      makeListing({ id: 'atlas', kind: 'plugin', summary: 'Play atlas' }),
    ])
    const { store } = storeOf([plugins.provider])
    const page = await store.listings(actor, { q: 'postgres' })
    expect(ids(page.listings)).toEqual(['pg@localix', 'pg@official', 'pg@community'])
  })

  test('relevance comes before trust: every word beats some of them', async () => {
    const plugins = fakeProvider('plugin', [
      from('localix', 'pg-only', { displayName: 'Postgres', summary: 'A database', tags: [] }),
      from('community', 'pg-review', {
        displayName: 'Postgres review',
        summary: 'Review Postgres migrations',
        tags: [],
      }),
    ])
    const { store } = storeOf([plugins.provider])
    expect(ids((await store.listings(actor, { q: 'postgres review' })).listings)).toEqual([
      'pg-review',
      'pg-only',
    ])
  })

  test('a name that says the query comes before a summary that does, whatever the trust', async () => {
    const plugins = fakeProvider('plugin', [
      from('official', 'observability', {
        displayName: 'Observability',
        summary: 'Watch your Kubernetes cluster',
        tags: [],
      }),
      from('community', 'kubernetes-devkit', {
        displayName: 'kubernetes-devkit',
        summary: 'Manifests and debugging for Kubernetes',
        tags: [],
      }),
    ])
    const { store } = storeOf([plugins.provider])
    expect(ids((await store.listings(actor, { q: 'kubernetes' })).listings)).toEqual([
      'kubernetes-devkit',
      'observability',
    ])
  })

  test('the package named exactly what was asked for comes first', async () => {
    const plugins = fakeProvider('plugin', [
      from('community', 'outside-in-code-review', {
        displayName: 'outside-in-code-review',
        summary: 'Code review from the outside in',
        tags: [],
      }),
      from('official', 'code-review', {
        displayName: 'code-review',
        summary: 'Automated code review for pull requests',
        tags: [],
      }),
    ])
    const { store } = storeOf([plugins.provider])
    expect(ids((await store.listings(actor, { q: 'code review' })).listings)[0]).toBe('code-review')
  })

  test('keeps to the shelf and filters the Store shows', async () => {
    const plugins = fakeProvider('plugin', [
      from('official', 'pg@official', { category: 'database' }),
      from('community', 'pg@community', { category: 'development' }),
    ])
    const { store } = storeOf([plugins.provider])
    const page = await store.listings(actor, { q: 'postgres', category: 'Data' })
    expect(ids(page.listings)).toEqual(['pg@official'])
    expect(
      ids((await store.listings(actor, { q: 'postgres', source: 'community' })).listings),
    ).toEqual(['pg@community'])
  })

  test('in the palette: five packages at most, none installed, each opening its Store page', async () => {
    const many = Array.from({ length: 8 }, (_, n) => from('official', `pg-${n}`))
    const installed = from('localix', 'pg-mine', {
      installs: [{ scope: 'user', enabled: true }],
    })
    const { store } = storeOf([fakeProvider('plugin', [...many, installed]).provider])
    const answer = await store.searchProvider.search('u1', { text: 'postgres' })
    const hits = Array.isArray(answer) ? answer : answer.hits
    expect(store.searchProvider.title).toBe('Store')
    expect(hits).toHaveLength(5)
    expect(hits.map((hit) => hit.uri).join(' ')).not.toContain('pg-mine')
    expect(hits[0]!.uri).toMatch(/^localix:\/\/ui\/work-item\/store\?kind=plugin&id=pg-/)
  })

  test('a long result list comes a page at a time', async () => {
    const many = Array.from({ length: 45 }, (_, n) => from('official', `pg-${n}`))
    const { store } = storeOf([fakeProvider('plugin', many).provider])
    const first = await store.listings(actor, { q: 'postgres' })
    expect(first.listings).toHaveLength(40)
    const second = await store.listings(actor, { q: 'postgres', cursor: first.nextCursor! })
    expect(second.listings).toHaveLength(5)
    expect(new Set([...ids(first.listings), ...ids(second.listings)]).size).toBe(45)
  })
})
