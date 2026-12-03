import {
  COMPONENT_KINDS,
  componentCount,
  hasUpdate,
  parseShelf,
  type DiscoverResponse,
  type Listing,
  type ListingConfig,
  type ListingsResponse,
  type Scope,
  type SourceView,
  type StoreProblem,
} from '@localixai/store'
import { makeListing } from '@localixai/store/testing'
import type { StorePageQuery } from '@/shared/api/store-client'
import { MonitorDown } from 'lucide-react'
import type { StoreInstallExtra } from '@/shared/lib/storeInstallExtra'
import { onShelf, shelfCounts } from '@localixai/store/testing'

export const HOSTED = 'https://hosted.test/mini-app-marketplace.json'
export const ADA = 'https://ada.test/mini-app-marketplace.json'

export const listing = (over: Partial<Listing> & { id: string }): Listing =>
  makeListing({ source: { id: HOSTED, label: 'Localix', trust: 'localix' }, ...over })

const count = (listings: Listing[], keys: (l: Listing) => (string | undefined)[]) => {
  const counts: Record<string, number> = {}
  for (const l of listings) for (const key of keys(l)) if (key) counts[key] = (counts[key] ?? 0) + 1
  return counts
}

const text = (l: Listing) =>
  [
    l.name,
    l.displayName,
    l.summary,
    ...l.tags,
    ...(l.components ?? []).flatMap((c) => [c.name, c.description ?? '']),
  ]
    .join(' ')
    .toLowerCase()

/** The server's answer for a query, the way the Store's index gives it: one page and a cursor. */
export function answer(listings: Listing[], query: StorePageQuery): ListingsResponse {
  const shelf = parseShelf(query.shelf)
  const words = (query.q ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  const found = listings.filter(
    (l) =>
      (!shelf || onShelf(l, shelf)) &&
      (!query.category || l.category === query.category) &&
      (!query.source || l.source.id === query.source) &&
      (!query.trust || l.source.trust === query.trust) &&
      (query.installed === undefined || l.installs.length > 0 === query.installed) &&
      words.every((word) => text(l).includes(word)),
  )
  const from = Number(query.cursor ?? 0)
  const limit = query.limit ?? 40
  const next = from + limit < found.length ? String(from + limit) : undefined
  return {
    listings: found.slice(from, from + limit),
    facets: {
      shelves: shelfCounts(listings),
      kind: count(found, (l) => [l.ref.kind]),
      component: count(found, (l) => COMPONENT_KINDS.filter((k) => componentCount(l, k) > 0)),
      category: count(found, (l) => [l.category]),
      source: count(found, (l) => [l.source.id]),
      installed: listings.filter((l) => l.installs.length > 0).length,
      updates: listings.filter(hasUpdate).length,
    },
    problems: [],
    ...(next ? { nextCursor: next } : {}),
  }
}

/**
 * An install extra the way the desktop app is offered, for listings with a screen (or the ones
 * named in `only`), recording what was made and removed.
 */
export function installExtra(
  opts: { has?: string[]; fails?: string; only?: string[]; made?: string[] } = {},
) {
  const made = opts.made ?? []
  const removed: string[] = []
  const extra: StoreInstallExtra = {
    id: 'desktop-app',
    label: 'Install as app',
    hint: 'Also adds it as an app with its own window',
    icon: MonitorDown,
    makes: 'desktop app',
    available: (l) =>
      opts.only
        ? opts.only.includes(l.ref.id)
        : l.contents !== 'unknown' && Boolean(l.contents.screen),
    has: (l) => (opts.has ?? []).includes(l.ref.id),
    make: async (l) => {
      made.push(l.ref.id)
      if (opts.fails) throw new Error(opts.fails)
    },
    remove: async (l) => void removed.push(l.ref.id),
  }
  return { extra, made, removed }
}

export interface StoreFake {
  listings: Listing[]
  problems?: StoreProblem[]
  sources?: SourceView[]
  previewFails?: string
  /** Kinds whose preview reads the address; the others refuse it. */
  understood?: string[]
  discover?: Partial<DiscoverResponse>
  /** The settings of an install, by listing id and scope. */
  configs?: Record<string, Partial<Record<Scope, ListingConfig>>>
  /** Reads that fail while set, by what is read; `recover` on the view clears them. */
  failing?: { page?: boolean; discover?: boolean; detail?: boolean; plan?: boolean }
  /** A provider's refusal of every save, in its words. */
  configFails?: string
  calls: string[]
  /** Every page read, as its query: `shelf=package:mini-app cursor=40`. */
  reads?: string[]
}

export const SOURCES: SourceView[] = [
  { kind: 'mini-app', id: HOSTED, label: 'Localix', url: HOSTED, builtIn: true, count: 0 },
]
