import type {
  MiniAppContributionsResponse,
  MiniAppRecord,
  MiniAppViewSpec,
} from '@/shared/api/contracts'

export interface MiniAppContribSnapshot {
  /**
   * The server answer this store was built from, verbatim (`GET /rpc/mini-apps/contributions`).
   * `null` before the first complete response, or for a frame restored from the previous launch,
   * which stores only the gating fields.
   */
  document: MiniAppContributionsResponse | null
  /** Names of enabled mini apps, or null before the first fetch resolves. */
  enabledNames: Set<string> | null
  /** Installed mini app records, including disabled apps and apps with no UI views. */
  miniApps: MiniAppRecord[]
  /** Sandboxed views contributed by enabled mini apps — one rail button + tab each. */
  views: MiniAppViewSpec[]
  /**
   * Server capability revision this store is converged to, or -1 when nothing has
   * loaded. `-1` rather than 0 because 0 is a real server revision ("no capability
   * mutation since boot") and must not read as "already up to date".
   */
  revision: number
}

export const EMPTY_SNAPSHOT: MiniAppContribSnapshot = {
  document: null,
  enabledNames: null,
  miniApps: [],
  views: [],
  revision: -1,
}

export function sameEnabledNames(
  left: ReadonlySet<string> | null,
  right: ReadonlySet<string> | null,
): boolean {
  if (left === null || right === null) return left === right
  return left.size === right.size && [...right].every((name) => left.has(name))
}
