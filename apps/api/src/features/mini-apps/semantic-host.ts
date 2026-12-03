/**
 * `host.semantic` for one mini app: a WORD-MATCH index over the mini app's own collections.
 *
 * Localix runs no embedding model, so the SDK's semantic seam is answered lexically: a query's
 * words are looked up in each item's title and text, and an item scores the share of them it holds
 * (`cosine`), spread as `z` so that holding at least half of the words stands out (`gate`). The
 * index keeps no copy: it pages through the mini app's source at query time, so there is nothing
 * to rebuild and `changed` has nothing to do.
 *
 * Every collection name a mini app passes is rewritten to `mini-app:<app>:<name>`, so a mini app
 * can read no other's items, and two mini apps may both call a collection `cards`.
 */
import type {
  SemanticIndexHost,
  SemanticMatch,
  SemanticSimilarOptions,
  SemanticSource,
} from '@localixai/mini-app-sdk/backend'

import { createOwnedRegistrations, type OwnedRegistrations } from '../../lib/owned-registrations'

const COLLECTION_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/
/** A query reads at most this many items of a collection: a mini app's own data, not a corpus. */
const MAX_SCANNED = 20_000
const PAGE = 500
const DEFAULT_LIMIT = 10
/** `z` per share of the query's words; holding half of them reaches the gate. */
const Z_SCALE = 4
const GATE = 2
const EXCERPT_CHARS = 240

/** The process-wide table of mini app sources, by their confined collection name. */
export interface LexicalIndex {
  registerSource(source: SemanticSource): () => void
  source(collection: string): SemanticSource | undefined
}

export function createLexicalIndex(): LexicalIndex {
  const sources = new Map<string, SemanticSource>()
  return {
    registerSource(source) {
      if (sources.has(source.collection))
        throw new Error(`semantic collection "${source.collection}" is already registered`)
      sources.set(source.collection, source)
      return () => {
        if (sources.get(source.collection) === source) sources.delete(source.collection)
      }
    },
    source: (collection) => sources.get(collection),
  }
}

export function miniAppCollection(miniAppName: string, collection: string): string {
  if (!COLLECTION_NAME.test(collection)) {
    throw new Error(
      `invalid semantic collection name "${collection}" (lowercase letters, digits, . _ -)`,
    )
  }
  return `mini-app:${miniAppName}:${collection}`
}

/** The words of a text, lowercased, letters and digits of any script. */
export function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

/** The share of `query`'s distinct words that `text` holds, 0 to 1. */
export function wordShare(query: readonly string[], text: string): number {
  if (query.length === 0) return 0
  const held = new Set(wordsOf(text))
  const distinct = new Set(query)
  let found = 0
  for (const word of distinct) if (held.has(word)) found += 1
  return found / distinct.size
}

function excerptAround(text: string, query: readonly string[]): string {
  const lower = text.toLowerCase()
  const at = Math.max(
    0,
    Math.min(...query.map((word) => lower.indexOf(word)).filter((i) => i >= 0)),
  )
  const start = Math.max(0, at - EXCERPT_CHARS / 4)
  return text.slice(start, start + EXCERPT_CHARS)
}

const inScope = (scope: string | null | undefined, wanted: SemanticSimilarOptions['scope']) =>
  wanted === undefined || (typeof wanted === 'string' ? [wanted] : wanted).includes(scope ?? '')

async function queryLexically(
  source: SemanticSource,
  userId: string,
  text: string,
  options: SemanticSimilarOptions = {},
): Promise<SemanticMatch[]> {
  const query = wordsOf(text)
  if (query.length === 0) return []
  const minZ = options.minZ ?? GATE
  const matches: SemanticMatch[] = []
  let scanned = 0
  for (let cursor: string | null = null; scanned < MAX_SCANNED;) {
    const page = await source.scan(cursor, PAGE)
    for (const item of page.items) {
      scanned += 1
      if (item.userId !== userId || !inScope(item.scope, options.scope)) continue
      const body = item.title ? `${item.title}\n${item.text}` : item.text
      const share = wordShare(query, body)
      const z = share * Z_SCALE
      if (share === 0 || z < minZ) continue
      matches.push({
        key: item.key,
        chunk: 0,
        excerpt: excerptAround(item.text, query),
        z,
        gate: GATE,
        cosine: share,
        scope: item.scope ?? null,
      })
    }
    if (!page.next) break
    cursor = page.next
  }
  return matches.sort((a, b) => b.cosine - a.cosine).slice(0, options.limit ?? DEFAULT_LIMIT)
}

export function createMiniAppSemanticHost(
  index: LexicalIndex,
  miniAppName: string,
  /** What each mini app holds: a reloaded backend replaces its own source instead of colliding. */
  registrations: OwnedRegistrations = createOwnedRegistrations(),
): SemanticIndexHost {
  const own = (collection: string) => miniAppCollection(miniAppName, collection)
  return {
    status: () => ({ ready: true, model: null }),
    registerSource(source) {
      const collection = own(source.collection)
      // The same mini app registering the collection again is its backend being loaded again: the
      // index keeps ONE registration and this load's closures answer through it. Which load answers
      // is the backend host's verdict (`settle`), so a duplicate it discards never displaces the
      // wired backend.
      return registrations.bind(miniAppName, `semantic:${collection}`, source, (current) =>
        index.registerSource({
          collection,
          label: source.label ?? source.collection,
          get version() {
            return current().version
          },
          scan: (cursor, limit) => current().scan(cursor, limit),
          read: (keys) => current().read(keys),
        }),
      ).dispose
    },
    // Nothing is stored, so nothing goes stale.
    changed: () => {},
    async query(userId, collection, text, options) {
      const source = index.source(own(collection))
      return source ? queryLexically(source, userId, text, options) : []
    },
    embed: async () => null,
    async rank(query, candidates) {
      const words = wordsOf(query)
      const ranked = candidates
        .map((candidate) => ({ key: candidate.key, cosine: wordShare(words, candidate.text) }))
        .sort((a, b) => b.cosine - a.cosine)
      return { model: 'lexical', ranked }
    },
  }
}
