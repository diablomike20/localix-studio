import type { NotificationOrigin } from './types'

function decoded(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Parse the React Router pathname into typed event provenance. */
export function routeEventOrigin(pathname: string): NotificationOrigin {
  const parts = pathname.split('/').filter(Boolean)
  // `/project/:projectId`.
  const projectId = decoded(parts[0] === 'project' ? parts[1] : undefined)
  return projectId ? { kind: 'project', projectId } : { kind: 'application' }
}

/** The project an event is about, if any. */
export function originProject(origin: NotificationOrigin): string | null {
  return origin.kind === 'application' ? null : origin.projectId
}

export function sameOrigin(left: NotificationOrigin, right: NotificationOrigin): boolean {
  if (left.kind !== right.kind) return false
  if (left.kind === 'application' || right.kind === 'application') return true
  if (left.projectId !== right.projectId) return false
  return left.kind !== 'resource' || right.kind !== 'resource'
    ? true
    : left.resourceKind === right.resourceKind && left.resourceId === right.resourceId
}
