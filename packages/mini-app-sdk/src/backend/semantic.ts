/**
 * SEMANTIC INDEX — the search seam the host offers mini apps over their own items.
 *
 * LEXICAL NOW. Localix runs no embedding model: a query matches the words of an item's title and
 * text, ranked by how many of the query's words an item holds and how close they sit. The shapes
 * below keep their meaning-search names so a mini app written against them keeps working; where a
 * field speaks of vectors, the host fills it from the word score (`cosine` is the share of the
 * query's words found, `z` the same score spread over the collection), and `embed` answers null.
 *
 * A producer describes its items as a {@link SemanticSource} (pull: the host pages through them
 * when it answers a query) and asks through a collection's `query`, or a search strategy through a
 * {@link SemanticQuery}. A match counts only when it stands out (`z >= zGate`), so a search can
 * still answer "no good matches" instead of always returning a top ten.
 */

/**
 * The `scope` of an item available everywhere (a global capability), beside items scoped to one
 * project: a query for a project asks for `[SEMANTIC_GLOBAL_SCOPE, projectId]`.
 */
export const SEMANTIC_GLOBAL_SCOPE = 'global'

/** What the search is for; kept for sources written for meaning search, unused by word match. */
export type SemanticTask = 'search' | 'question' | 'code' | 'similarity' | 'classification'

/** One item a source hands to the index; its title and text are what a query's words match. */
export interface SemanticSourceItem {
  /** Stable key within the collection — the producer's own id (message id, card id…). */
  key: string
  /** Owner. The index never answers one user's query with another user's items. */
  userId: string
  /** The text a query matches. Empty text leaves the item out. */
  text: string
  /** Optional heading, matched with the text: a query's words count in either. */
  title?: string
  /** One filter value queries may restrict to (a project id, a board id). */
  scope?: string | null
  /**
   * The key of the item this one belongs to (a message's chat), when deleting that one deletes
   * this one too: the host removes every item under a deleted parent without a key per child.
   */
  parent?: string | null
  /** Task the item is retrieved for. Default `search`. */
  task?: SemanticTask
}

/** A page of a full scan. `next: null` ends the scan. */
export interface SemanticSourcePage {
  items: SemanticSourceItem[]
  next: string | null
}

/**
 * A producer's items, readable by the host. Registered once; the host decides when to read.
 *
 * `scan` walks every item (backfill and reconcile); `read` answers for the keys the producer
 * reported changed. A key `read` does not return is treated as deleted.
 */
export interface SemanticSource {
  /**
   * Collection name. A mini app's names are namespaced by the host
   * (`mini-app:<name>:<collection>`).
   */
  collection: string
  /** What a person calls these items (`Messages`, `Cards`), where the index lists its categories. */
  label?: string
  /** Bump to re-read every item, e.g. after changing what `text` contains. */
  version: number
  scan(cursor: string | null, limit: number): Promise<SemanticSourcePage>
  read(keys: string[]): Promise<SemanticSourceItem[]>
  /** How many items a full scan will visit — only for the progress bar. */
  count?(): Promise<number>
}

/** One stored chunk that matched a query. */
export interface SemanticMatch {
  key: string
  /** Which chunk of the item matched (0 for short items). */
  chunk: number
  /** The matched chunk's text. */
  excerpt: string
  /** Standardized score for THIS query against the whole collection of this user. */
  z: number
  /**
   * The z this collection's matches must reach to count as standing out. It grows with the
   * collection: the best of N unrelated items is itself near √(2·ln N) deviations above the mean,
   * so a fixed gate would always pass the top of the noise.
   */
  gate: number
  cosine: number
  scope: string | null
}

export interface SemanticSimilarOptions {
  /** Best chunk per item, at most this many items. Default 50. */
  limit?: number
  /** Only items with one of these scope values. */
  scope?: string | readonly string[]
  /** Minimum z. Default: no minimum — callers fuse and gate themselves. */
  minZ?: number
}

/**
 * The semantic half of one search query. Present on a `SearchQuery` only when the person
 * turned semantic search on AND the engine can answer; absent means the lexical strategy.
 * The query is read once and shared by every provider that asks.
 */
export interface SemanticQuery {
  /** The floor of every collection's `gate` (small collections use it as is). */
  readonly zGate: number
  /**
   * True when the index could not answer within its budget: `similar` then answered empty and
   * this search was the lexical strategy alone.
   */
  readonly missed?: boolean
  similar(collection: string, options?: SemanticSimilarOptions): Promise<SemanticMatch[]>
}

/** Where the index stands, for a mini app deciding whether to offer its search. */
export interface SemanticIndexStatus {
  ready: boolean
  model: { id: string; label: string; dimensions: number } | null
}

/** One candidate {@link SemanticVectors.rank} compares the query with. */
export interface SemanticCandidate {
  key: string
  text: string
}

/** Candidates best match first, with each one's word score (`cosine`) against the query. */
export interface SemanticRanking {
  model: string
  ranked: { key: string; cosine: number }[]
}

/**
 * Comparing a few texts now (a picker, dedupe) rather than searching a stored collection. The host
 * ranks them by the same word score as its index; `embed` answers null, as the host has no vectors.
 * A null answer means the host cannot compare now, and the caller falls back to its own way.
 */
export interface SemanticVectors {
  /** What would compare now, or null while nothing can. */
  ready(): { model: string; dimensions: number } | null
  /** Raw vectors, for a consumer that needs them (clustering, dedupe). */
  embed(
    texts: readonly string[],
    options: { role: 'query' | 'document'; task?: SemanticTask },
  ): Promise<{ model: string; dimensions: number; vectors: Float32Array[] } | null>
  /**
   * `candidates` that hold the most of `query`'s words first. `task` is kept for callers written
   * for an earlier host; word match ignores it.
   */
  rank(
    query: string,
    candidates: readonly SemanticCandidate[],
    options?: { task?: SemanticTask },
  ): Promise<SemanticRanking | null>
}

/** The host capability a mini app backend receives as `host.semantic`. */
export interface SemanticIndexHost extends Omit<SemanticVectors, 'ready'> {
  status(): SemanticIndexStatus
  /** Register a source of the mini app's own items. Returns the unregister disposer. */
  registerSource(source: SemanticSource): () => void
  /** Tell the host these keys of the mini app's collection changed (or were deleted). */
  changed(collection: string, keys: readonly string[]): void
  /** Query one of the mini app's own collections by the words of `text`. */
  query(
    userId: string,
    collection: string,
    text: string,
    options?: SemanticSimilarOptions & { task?: SemanticTask },
  ): Promise<SemanticMatch[]>
}
