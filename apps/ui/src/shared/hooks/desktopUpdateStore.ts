import type { DesktopUpdateState } from './useDesktopUpdate'

/**
 * The desktop update state every reader shares.
 * Module state, read through `useSyncExternalStore` by `useDesktopUpdate`.
 */

// ONE state for every reader. Each hook instance used to keep its own copy, so a check run from
// Settings would have left the rail button silent until its next hourly poll.
let shared: DesktopUpdateState | null = null
export const sharedUpdate = (): DesktopUpdateState | null => shared
const listeners = new Set<() => void>()
export function publish(next: DesktopUpdateState | null) {
  shared = next
  for (const listener of listeners) listener()
}
export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
