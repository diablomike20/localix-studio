// Row type for the capability rule table. Split out of `types.ts` only for size; it belongs
// to the same registry, which re-exports it.

/**
 * One statement about what Studio lets run.
 *
 * A switch and a rule are the same shape: `mini-app:kanban` over resource `*` with effect
 * `deny` turns the mini app off, while `mini-app:*` over `untrusted` with effect `ask` puts the
 * question before a dropped-in one runs. `position` orders the list from general to specific —
 * the LAST match wins, so an exception is stated after the rule it excepts.
 *
 * One list per person. The agent a person runs is their own harness, reached through localixd;
 * these rules say what Studio itself lets the mini apps do.
 */
export interface CapabilityRuleTable {
  user_id: string
  position: number
  /** The capability: `mini-app:kanban`, `mini-app:*`. */
  action: string
  /** What it is used ON. `*` means the capability itself, so the row is a switch. */
  resource: string
  /** `allow` | `ask` | `deny`. */
  effect: string
  /** Shown when the rule blocks or prompts. */
  message: string | null
}
