import { toast } from './notify'

/**
 * The project the workbench page shows, published by the page so the layers below it (a file
 * drop, a command) can scope what they open without reaching up into the page. Work items open
 * in a project; with none, the action is refused out loud.
 */
let current: string | null = null
const listeners = new Set<() => void>()

export function publishPageProject(projectId: string | null): () => void {
  current = projectId
  listeners.forEach((listener) => listener())
  return () => {
    if (current === projectId) {
      current = null
      listeners.forEach((listener) => listener())
    }
  }
}

export function pageProjectCurrent(): string | null {
  return current
}

export function subscribePageProject(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function requireProject(projectId: string | null): string | null {
  if (!projectId) toast.info('Open a project first')
  return projectId
}

export function pageProjectOrNotify(): string | null {
  return requireProject(current)
}
