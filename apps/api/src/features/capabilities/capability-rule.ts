/**
 * WHAT MAY RUN — one rule shape, and one way to answer it.
 *
 * A rule names a capability (`mini-app:kanban`), what it is used on (`*` for the capability
 * itself, or the artifact's trust class, `ext/trust.ts`) and an effect. A switch is such a rule:
 * turning a mini app off is `mini-app:kanban` over `*` with effect `deny`.
 *
 * ONE LIST, AND THE LAST MATCH WINS. A list is ordered from general to specific —
 * `mini-app:* untrusted ask` then `mini-app:kanban * allow` means "ask before a dropped-in mini
 * app runs, except this one" — so a later row is the more specific statement and it decides.
 */

/** The three answers a rule can give. No strictness order: nothing composes. */
export type Effect = 'allow' | 'ask' | 'deny'

/** One rule. Both `action` and `resource` accept `*` wildcards: `mini-app:*` is every mini app. */
export interface Rule {
  action: string
  resource: string
  effect: Effect
  /** Shown when the rule blocks or prompts. */
  message?: string
}

/**
 * Glob match with `*` standing for any run of characters. Deliberately not a full glob: a
 * capability name and a trust class are flat tokens, and `?`/`[...]` classes buy nothing here
 * while making a stored pattern hard to read at a glance.
 */
export function matches(pattern: string, value: string): boolean {
  if (pattern === '*') return true
  if (!pattern.includes('*')) return pattern === value
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${escaped}$`, 's').test(value)
}

/**
 * The matching rule, or undefined when the list says nothing about this call.
 *
 * LAST match wins, because a list is ordered from general to specific. Taking the strictest
 * instead would make the general rule unreachable and turn every allowlist with one exception
 * into a blanket denial.
 */
function verdictIn(rules: readonly Rule[], action: string, resource: string): Rule | undefined {
  for (let i = rules.length - 1; i >= 0; i -= 1) {
    const rule = rules[i]!
    if (matches(rule.action, action) && matches(rule.resource, resource)) return rule
  }
  return undefined
}

/** The answer, and the rule responsible for it. */
export interface Verdict {
  effect: Effect
  /** The rule that produced this effect; absent when nothing matched. */
  rule?: Rule
}

/**
 * What the rules say about one (action, resource), or the fallback when they say nothing. What
 * silence means is the artifact's trust class (`ext/trust.ts`), which the caller passes in.
 */
export function evaluate(
  rules: readonly Rule[],
  action: string,
  resource: string,
  fallback: Effect,
): Verdict {
  const rule = verdictIn(rules, action, resource)
  return rule ? { effect: rule.effect, rule } : { effect: fallback }
}
