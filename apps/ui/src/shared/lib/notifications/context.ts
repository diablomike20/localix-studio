import type { NotificationOrigin } from './types'
import { routeEventOrigin } from './origin'

let activeOrigin: NotificationOrigin = { kind: 'application' }

/** React Router writes the authoritative visible scope here for non-React publishers. */
export function setActiveEventRoute(pathname: string): void {
  activeOrigin = routeEventOrigin(pathname)
}

export function activeEventOrigin(): NotificationOrigin {
  return activeOrigin
}

export function resetActiveEventRoute(): void {
  activeOrigin = { kind: 'application' }
}
