import type { Scope, ShelfId, StoreCategory, StoreProvider, Trust } from '@localixai/store'

import type { StoreIndexRepository } from './index-repository'

/** What narrows a page: a shelf, a search, a scope, installed or not, and the facets' filters. */
export interface ListingQuery {
  shelf?: ShelfId
  q?: string
  scope?: Scope
  installed?: boolean
  category?: StoreCategory
  source?: string
  trust?: Trust
  projectId?: string
  cursor?: string
  limit?: number
}

/** What `createStoreService` is built from (`bootstrap/store.ts`). */
export interface StoreServiceDeps {
  providers: readonly StoreProvider[]
  index: StoreIndexRepository
  now?: () => number
}
