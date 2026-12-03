import type { Kysely } from 'kysely'

import type { AppDatabase } from '../../db'
import { resolveCapabilities, type CapabilityKind, type ResolvedCapabilities } from './resolve'
import { createCapabilityRuleRepository } from './rule-repository'
import { applyRuleChanges, type RuleChange } from './rule-changes'
import type { Effect } from './capability-rule'
import { trustFallback, type TrustClass } from '../ext/trust'

/**
 * What may run, for one item — ONE answer, not a rule plus a gate to combine it with.
 *
 * This used to be three-valued (`decided()` returning true / false / undefined) so that a
 * caller could write `decided(kind, name) ?? trustGate(item)`. Two owners, one question, and
 * every call site free to combine them slightly differently.
 *
 * The artifact's trust class travels IN, as the rule's resource — so `mini-app:* untrusted ask`
 * is an ordinary row, `mini-app:kanban * allow` is the ordinary row that answers over it, and
 * what silence means is the one thing the class still decides (`trustFallback`).
 *
 * Narrower than `ResolvedCapabilities` on purpose: a catalog fuses discovery with a verdict
 * and has no business with provenance or argument patterns.
 */
export interface AvailabilityReader {
  /**
   * `allow` — it may run. `deny` — it may not. `ask` — nobody has decided and the artifact
   * is not one that may decide for itself; the user is asked before it runs.
   *
   * `trust` defaults to `bundled`: silence allows an artifact nobody has a trust question about.
   */
  effectFor(kind: CapabilityKind, name: string, trust?: TrustClass): Effect
}

/**
 * Narrow already-resolved rules to that one answer.
 *
 * Separate from the read below so a caller that already resolved the rules reads them once:
 * a second read could only produce a different answer — the one failure this feature exists
 * to prevent.
 */
export function availabilityOf(resolved: ResolvedCapabilities): AvailabilityReader {
  return {
    effectFor: (kind, name, trust = 'bundled') => {
      const verdict = resolved.verdict(kind, name, trust)
      // A rule that matched is the answer. Nothing matching means the artifact's own class
      // decides — which is the only place a default varies by item rather than by kind.
      return verdict.rule ? verdict.effect : trustFallback(trust)
    },
  }
}

/**
 * Read the person's rules and expose them as the three-way answer above.
 *
 * A function rather than a cached object: a catalog is built per request, and
 * a verdict that outlived the toggle that changed it is exactly the staleness this
 * feature exists to end. The read is one statement over `capability_rule`.
 */
export async function readAvailability(
  db: Kysely<AppDatabase>,
  input: { userId: string },
): Promise<AvailabilityReader> {
  return availabilityOf(await resolveCapabilities(createCapabilityRuleRepository(db), input))
}

/**
 * The write half: turn a decision into a rule.
 *
 * A port, and the ONLY way availability is stored, so two switches cannot disagree about what
 * "off" means. Each owning service keeps its own side effects; only the bit belongs here.
 * A request routinely spans kinds, so it is one read-modify-write of the list.
 */
export interface AvailabilityWriter {
  apply(userId: string, changes: readonly RuleChange[]): Promise<void>
}

export function createAvailabilityWriter(db: Kysely<AppDatabase>): AvailabilityWriter {
  const rules = createCapabilityRuleRepository(db)
  return {
    async apply(userId, changes) {
      if (changes.length === 0) return
      // The repository advances the revision once the write commits.
      await rules.mutate(userId, (current) => applyRuleChanges(current, changes))
    },
  }
}
