import type { Effect } from '../capabilities/capability-rule'

/**
 * WHAT AN ARTIFACT IS, so a rule can say something about it.
 *
 * A trust class is not a decision. It is a FACT about the artifact, carried into the rule's
 * `resource` slot, so `mini-app:* untrusted ask` is an ordinary row a person can read, write and
 * delete, and `mini-app:kanban * allow` is the ordinary row that answers over it.
 *
 * `untrusted` is the hard boundary: a folder that appeared in `~/.localix/mini-apps` is not a
 * decision anybody made, whether or not it carries code, so every mini app is `untrusted`
 * (Localix ships none: X5). `bundled` is what ships with the application and runs unless a rule
 * says otherwise.
 */
export type TrustClass = 'bundled' | 'untrusted'

/**
 * What the class means when NO rule mentions the artifact.
 *
 * The one place a fallback varies, and it varies by the artifact rather than by its kind —
 * because a bundled artifact and a dropped-in one of the same kind deserve opposite answers.
 *
 * `ask` rather than `deny` for an untrusted one: the user installed the
 * thing, so the honest default is to put the question to them rather than to fail silently,
 * which is what an unexplained "off" had been doing.
 */
export const trustFallback = (trust: TrustClass): Effect => (trust === 'bundled' ? 'allow' : 'ask')
