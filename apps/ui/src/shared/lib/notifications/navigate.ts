import type { NotificationEntry } from './types'
import { originProject } from './origin'

/**
 * Pure: a row navigates to its source only when it carries a project-bearing origin. Trace
 * display text is never consulted.
 */
export function notificationNavTarget(entry: NotificationEntry): string | null {
  return originProject(entry.origin)
}
