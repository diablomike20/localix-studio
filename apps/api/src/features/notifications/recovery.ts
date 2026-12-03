import { localixUiUri, settingsUiUri } from '@localixai/mini-app-sdk/navigation'

import type { InboxAction } from './contracts'

/**
 * WHAT A PERSON CAN DO ABOUT A PROBLEM, as a typed verb an Event Center row renders as a control,
 * instead of prose with no control near it:
 *
 *   open-settings:<tab>[/<anchor>]   a settings section
 *   open-store:<kind>[/<id>]         a Store shelf or page, where mini apps and plugins are managed
 *
 * Destinations are built with the SDK's navigation helpers (`@localixai/mini-app-sdk/navigation`),
 * the same ones every `/open` result uses, so a renamed tab breaks here only if it breaks
 * everywhere.
 */
export type Recovery = `open-settings:${string}` | `open-store:${string}`

type ParsedRecovery =
  | { verb: 'open-settings'; tab: string; anchor?: string }
  | { verb: 'open-store'; kind: string; id?: string }

function parseRecovery(value: Recovery): ParsedRecovery | null {
  const colon = value.indexOf(':')
  const verb = value.slice(0, colon)
  const param = value.slice(colon + 1)
  // Split at the FIRST slash only: an anchor names a row, and a row's name may hold one.
  const slash = param.indexOf('/')
  const head = slash < 0 ? param : param.slice(0, slash)
  const tail = slash < 0 ? '' : param.slice(slash + 1)
  if (!head) return null
  if (verb === 'open-settings') return { verb, tab: head, ...(tail ? { anchor: tail } : {}) }
  return { verb: 'open-store', kind: head, ...(tail ? { id: tail } : {}) }
}

/** The `localix://` destination a recovery opens. */
function recoveryUri(recovery: ParsedRecovery): string {
  return recovery.verb === 'open-settings'
    ? settingsUiUri(recovery.tab, recovery.anchor ? { anchor: recovery.anchor } : {})
    : localixUiUri('work-item', ['store'], { kind: recovery.kind, id: recovery.id })
}

/** The journal action for a recovery. */
export function recoveryAction(recovery: Recovery, label?: string): InboxAction {
  const parsed = parseRecovery(recovery)
  if (!parsed) throw new Error(`Not a recovery: ${recovery}`)
  return {
    id: parsed.verb,
    label: label ?? (parsed.verb === 'open-settings' ? 'Open settings' : 'Open in the Store'),
    kind: 'navigate',
    uri: recoveryUri(parsed),
    available: true,
  }
}
