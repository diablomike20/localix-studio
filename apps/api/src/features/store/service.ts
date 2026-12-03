import {
  LISTINGS_PAGE,
  type DiscoverResponse,
  type ListingRef,
  type ListingsResponse,
  type PackageKind,
  type RemoveResult,
  type Scope,
  type SourceView,
  type StoreActivity,
  type StoreActor,
  type StoreProvider,
} from '@localixai/store'

import { NotFoundError } from '../../lib/domain-errors'
import { activityOf } from './activity'
import { configService } from './config'
import { discoverOf, relatedOf } from './discover'
import { pageProblems } from './page-problems'
import { withProjectInstalls } from './project-installs'
import { staticScore } from './ranking'
import { unsupported } from './unsupported'
import { createStoreSearchProvider, rankStoreListings } from './search-provider'
import { sourcesOf } from './sources'
import { createStoreSync, watchProviders } from './store-runs'

export type { ListingQuery, StoreServiceDeps } from './service-types'
import type { ListingQuery, StoreServiceDeps } from './service-types'
import { applyUpdates, sourceActions } from './service-updates'

/** Where a page of search results starts: how many came before it. */
const searchOffset = (cursor: string | undefined) => {
  const at = cursor ? Number(cursor) : 0
  return Number.isInteger(at) && at > 0 ? at : 0
}

/**
 * THE STORE (`docs/internals/store.md`, `store-scale.md`): the one place that lists, installs,
 * updates and removes mini apps and Claude Code plugins. It holds the providers `bootstrap/` hands
 * it (A4) and imports no feature that owns a kind (X1); everything it shows is a listing a provider
 * projected into its SQLite index. The index is derived: a provider's or a change notice's word
 * that something moved starts a sync off the request path, and the poke goes out once it is
 * written (P9, P11). A search ranks the same index, and that ranking is also the `store` provider
 * of global search.
 */
export function createStoreService(deps: StoreServiceDeps) {
  const now = deps.now ?? Date.now
  const providers = new Map(deps.providers.map((provider) => [provider.kind, provider]))
  const runs = createStoreSync({
    providers: deps.providers,
    index: deps.index,
    now,
    sourcesSignature: async () =>
      JSON.stringify((await sourcesOf(deps.providers, deps.index)).sources),
  })
  watchProviders(deps.providers, runs.invalidate)

  const providerOf = (kind: PackageKind): StoreProvider => {
    const provider = providers.get(kind)
    if (!provider)
      throw new NotFoundError('store_kind_unknown', `The Store has no ${kind} packages`)
    return provider
  }

  const update = async (ref: ListingRef, scope: Scope, actor: StoreActor) => {
    const provider = providerOf(ref.kind)
    if (!provider.update) throw unsupported(ref.kind, 'be updated')
    await provider.update(ref.id, scope, actor)
  }

  const search = {
    index: deps.index,
    ready: (userId: string) => runs.ready({ userId }),
    staticOf: (listing: Parameters<typeof staticScore>[0]) => staticScore(listing, { now: now() }),
  }

  return {
    /** A change notice the Store did not hear from a provider (`bootstrap/` relays them). */
    invalidate: runs.invalidate,
    /** Hear every change to what the Store lists, once it is indexed; returns the unsubscribe. */
    subscribe: runs.subscribe,
    /** Hear every write to, or change of, the sources the Store reads from. */
    subscribeSources: runs.subscribeSources,
    /** Resolves when every sync started so far has been written. */
    settled: runs.settled,
    /** The `store` provider of the global search registry. */
    searchProvider: createStoreSearchProvider(search),

    async listings(actor: StoreActor, query: ListingQuery): Promise<ListingsResponse> {
      await runs.ready(actor)
      const filters = {
        ...(query.shelf ? { shelf: query.shelf } : {}),
        ...(query.scope ? { scope: query.scope } : {}),
        ...(query.installed !== undefined ? { installed: query.installed } : {}),
        ...(query.category ? { category: query.category } : {}),
        ...(query.source ? { source: query.source } : {}),
        ...(query.trust ? { trust: query.trust } : {}),
      }
      const limit = query.limit ?? LISTINGS_PAGE
      const text = query.q?.trim()
      const [page, facets] = await Promise.all([
        text
          ? rankStoreListings(search, actor.userId, text, filters).then((ranked) => {
              const from = searchOffset(query.cursor)
              const end = from + limit
              return {
                listings: ranked.slice(from, end).map((hit) => hit.listing),
                ...(ranked.length > end ? { nextCursor: String(end) } : {}),
              }
            })
          : deps.index.page(actor.userId, filters, {
              limit,
              ...(query.cursor ? { cursor: query.cursor } : {}),
            }),
        deps.index.facets(actor.userId, filters),
      ])
      const shown = query.projectId
        ? await withProjectInstalls(page, {
            providers: deps.providers,
            index: deps.index,
            userId: actor.userId,
            projectId: query.projectId,
            filters,
            first: !query.cursor && !text,
          })
        : page
      return { ...shown, facets, problems: pageProblems(runs.problems(actor), query) }
    },

    async detail(ref: ListingRef, actor: StoreActor) {
      await runs.ready(actor)
      const detail = await providerOf(ref.kind).detail(ref.id, actor)
      // What a fetched package contains is written back, so its card and shelves show it.
      if (detail.contents !== 'unknown' || detail.components.length > 0)
        await deps.index.rememberComponents(ref, detail.components)
      const indexed = await deps.index.get(actor.userId, ref)
      if (!indexed) return detail
      return {
        ...detail,
        ...(indexed.alsoIn?.length ? { alsoIn: indexed.alsoIn } : {}),
        ...(await relatedOf(deps.index, actor.userId, indexed)),
      }
    },

    /** What Discover shows (`discover.ts`). */
    async discover(actor: StoreActor): Promise<DiscoverResponse> {
      await runs.ready(actor)
      return discoverOf({ index: deps.index, providers: deps.providers, actor, now: now() })
    },

    /** The packages that open a file like `path`, of every kind that opens files, best first. */
    async openers(path: string, actor: StoreActor) {
      const asked = deps.providers.flatMap((provider) =>
        provider.openers ? [provider.openers(path, actor)] : [],
      )
      return { listings: (await Promise.all(asked)).flat() }
    },

    async plan(ref: ListingRef, scope: Scope, actor: StoreActor) {
      const provider = providerOf(ref.kind)
      if (!provider.plan) throw unsupported(ref.kind, 'be installed')
      return provider.plan(ref.id, scope, actor)
    },

    async install(ref: ListingRef, scope: Scope, consent: { plan: boolean }, actor: StoreActor) {
      const provider = providerOf(ref.kind)
      if (!provider.install) throw unsupported(ref.kind, 'be installed')
      await provider.install(ref.id, scope, consent, actor)
    },

    update,

    async remove(ref: ListingRef, scope: Scope, actor: StoreActor): Promise<RemoveResult> {
      const result = await providerOf(ref.kind).remove(ref.id, scope, actor)
      return { warnings: result?.warnings ?? [] }
    },

    async setEnabled(ref: ListingRef, scope: Scope, enabled: boolean, actor: StoreActor) {
      const provider = providerOf(ref.kind)
      if (!provider.setEnabled) throw unsupported(ref.kind, 'be switched off')
      await provider.setEnabled(ref.id, scope, enabled, actor)
    },

    async setAutoUpdate(ref: ListingRef, on: boolean, actor: StoreActor) {
      const provider = providerOf(ref.kind)
      if (!provider.setAutoUpdate) throw unsupported(ref.kind, 'switch auto-update')
      await provider.setAutoUpdate(ref.id, on, actor)
    },

    ...configService(providerOf),

    /** Every source, with when it was last read and why not, and the kinds one can be added for. */
    sources: (): Promise<{ sources: SourceView[]; addable: PackageKind[] }> =>
      sourcesOf(deps.providers, deps.index),

    ...sourceActions(providerOf, runs),

    /** The jobs in flight and the updates offered, every kind's, from the index. */
    async activity(actor: StoreActor): Promise<StoreActivity> {
      await runs.ready(actor)
      return activityOf(await deps.index.stated(actor.userId))
    },

    /**
     * Every provider fetches its sources again (the six-hourly sync); what moved is indexed off
     * the request path. A provider that cannot is left as it was.
     */
    async refreshSources(): Promise<void> {
      await Promise.all(
        deps.providers.map(async (provider) => provider.refresh?.().catch(() => {})),
      )
      runs.invalidate()
    },

    /** Update all (`service-updates.ts`): returns what was queued. */
    applyUpdates: (actor: StoreActor): Promise<ListingRef[]> =>
      applyUpdates({ providers: deps.providers, index: deps.index, runs, update }, actor),
  }
}

export type StoreService = ReturnType<typeof createStoreService>
