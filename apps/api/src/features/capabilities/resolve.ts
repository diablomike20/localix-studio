import { evaluate, type Effect, type Verdict } from './capability-rule'
import type { Rule } from './capability-rule'
import type { CapabilityRuleRepository } from './rule-repository'

/**
 * THE capability resolver: from a person's rules to what Studio lets run.
 *
 * One call answers for every kind, so the Store, the settings screen and a mini app's host cannot
 * disagree. There is no chain: one ordered list, last match wins.
 */

/**
 * How a capability is addressed. The prefix is the kind; the rest is the name. A mini app is the
 * one kind Studio itself runs (a chat's tools, plugins and MCP servers are its harness's), and
 * its own prefix keeps a rule about it from ever reaching a plugin of the same name.
 */
const ACTION_PREFIX = {
  'mini-app': 'mini-app:',
} as const
export type CapabilityKind = keyof typeof ACTION_PREFIX

export const actionFor = (kind: CapabilityKind, name: string) => `${ACTION_PREFIX[kind]}${name}`

/** What a list that says nothing means here; a caller with a trust class answers over it. */
const FALLBACK: Effect = 'allow'

export interface ResolvedCapabilities {
  /** The verdict, with the rule responsible for it. */
  verdict(kind: CapabilityKind, name: string, resource?: string): Verdict
}

export interface ResolveInput {
  userId: string
}

export async function resolveCapabilities(
  repo: CapabilityRuleRepository,
  input: ResolveInput,
): Promise<ResolvedCapabilities> {
  return composeCapabilities(await repo.read(input.userId))
}

/** The pure half — the rules already loaded, so the decision itself is directly testable. */
export function composeCapabilities(rules: readonly Rule[]): ResolvedCapabilities {
  return {
    verdict: (kind, name, resource = '*') =>
      evaluate(rules, actionFor(kind, name), resource, FALLBACK),
  }
}
