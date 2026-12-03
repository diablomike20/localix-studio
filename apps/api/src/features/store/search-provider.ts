import { localixUiUri } from '@localixai/uri'
import { z } from 'zod'
import {
  scopeSchema,
  STORE_CATEGORIES,
  trustSchema,
  type Listing,
  type ListingRef,
} from '@localixai/store'

import { ftsOrQuery, queryTerms } from '../../lib/fts-query'
import { bestFieldScore } from '@localixai/mini-app-sdk/backend'
import type { SearchHit, SearchProvider, SearchQuery } from '@localixai/mini-app-sdk/backend'
import { fuse, isLookupQuery, unitScore, wordCoverage, type FusionInput } from '../search/hybrid'
import type { StoreIndexRepository } from './index-repository'
import type { IndexFilters } from './index-repository-filters'

/**
 * SEARCHING THE STORE (`docs/internals/store-scale.md`, "One search, two places"): the Store's
 * own search field ranks its index here, and the same ranking is the `store` provider of global
 * search, which the palette asks for packages not installed, five at most. Words come from FTS5
 * over the filtered index and the shared `fuse` puts them on one scale, as `catalogHits` does.
 * Relevance comes first; the static score breaks near ties, so a Localix package stays above an
 * equal community one.
 */

export const STORE_SEARCH_DOMAIN = 'store'
/** Store hits the palette shows below the installed ones. */
export const PALETTE_HITS = 5
const WORD_CANDIDATES = 200
/** What a name that is exactly the query adds, so `code-review` leads a search for "code review". */
const EXACT_NAME = 3
/** How much of a hit's score the static score decides: enough to order near ties only. */
const TIE_SHARE = 0.15

/** A hit's score in [0, 1]: its relevance, with the static score (in [0, 1]) deciding near ties. */
export const relevance = (fused: number, tie: number) =>
  (1 - TIE_SHARE) * unitScore(fused) + TIE_SHARE * tie

/** What a caller of the `store` provider may send as `providerOptions`: the Store's filters. */
export const storeSearchOptionsSchema = z.object({
  filters: z.object({
    shelf: z.string().optional(),
    scope: scopeSchema.optional(),
    installed: z.boolean().optional(),
    category: z.enum(STORE_CATEGORIES).optional(),
    source: z.string().optional(),
    trust: trustSchema.optional(),
  }),
})

/** Where a Store hit leads: the Store, open on the listing's page. */
export const storeListingUri = (ref: ListingRef) =>
  localixUiUri('work-item', ['store'], { kind: ref.kind, id: ref.id })

/** Whether two texts are the same words, whatever joins them. */
const sameWords = (a: string, b: string) => {
  const words = (text: string) =>
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .join(' ')
  return words(a) !== '' && words(a) === words(b)
}

const textOf = (listing: Listing) =>
  [
    listing.displayName,
    listing.name,
    ...listing.tags,
    listing.summary,
    ...(listing.components ?? []).map((part) => part.name),
  ].join(' ')

export interface StoreSearchDeps {
  index: Pick<StoreIndexRepository, 'wordCandidates' | 'byRefs'>
  /** The person's index is built (the first time, it is waited for). */
  ready: (userId: string) => Promise<void>
  /** A listing's static score, for the tie-break. */
  staticOf: (listing: Listing) => number
}

/** The listings that match `text` under `filters`, best first, each with its score in [0, 1]. */
export async function rankStoreListings(
  deps: StoreSearchDeps,
  userId: string,
  text: string,
  filters: IndexFilters,
): Promise<Array<{ listing: Listing; score: number }>> {
  await deps.ready(userId)
  const terms = queryTerms(text, { prefixLast: true })
  const words = await deps.index.wordCandidates(userId, ftsOrQuery(terms), filters, WORD_CANDIDATES)
  const listings = await deps.index.byRefs(
    userId,
    words.map((word) => word.ref),
    filters,
  )
  const inputs: FusionInput[] = [...listings].map(([key, listing]) => ({
    key,
    textScore: bestFieldScore([listing.displayName, listing.name], text),
    coverage: wordCoverage(terms, textOf(listing)),
  }))
  const fused = fuse(inputs, { zGate: Number.POSITIVE_INFINITY, lookup: isLookupQuery(terms) })
  return fused
    .map((result) => {
      const listing = listings.get(result.key)!
      // A name that says the query outranks a summary that does: words in the name count once
      // more, and a name that is exactly the query counts as a strong match.
      const named =
        wordCoverage(terms, `${listing.displayName} ${listing.name}`) +
        (sameWords(listing.name, text) || sameWords(listing.displayName, text) ? EXACT_NAME : 0)
      const tie = Math.min(1, deps.staticOf(listing) / 3)
      return { listing, score: relevance(result.score + named, tie) }
    })
    .sort((a, b) => b.score - a.score)
}

/** The Store's provider in global search: the palette's packages, or the filters a caller sent. */
export function createStoreSearchProvider(deps: StoreSearchDeps): SearchProvider {
  return {
    id: STORE_SEARCH_DOMAIN,
    title: 'Store',
    tier: 'eager',
    icon: 'store',
    async search(userId, query: SearchQuery) {
      const options = storeSearchOptionsSchema.safeParse(query.providerOptions)
      // From the palette: what can still be added, a few at most.
      const palette = !options.success
      const filters = (palette ? { installed: false } : options.data.filters) as IndexFilters
      const ranked = await rankStoreListings(deps, userId, query.text, filters)
      const hits = ranked.map(({ listing, score }): SearchHit => {
        const uri = storeListingUri(listing.ref)
        return {
          id: uri,
          uri,
          domain: STORE_SEARCH_DOMAIN,
          title: listing.displayName,
          subtitle: listing.summary,
          icon: 'store',
          score,
          matchedBy: 'words',
        }
      })
      return palette ? hits.slice(0, PALETTE_HITS) : hits
    },
  }
}
