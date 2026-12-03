import { createEventChannel } from './eventChannel'

/**
 * Seam between a surface that offers "Search all projects…" (the titlebar breadcrumb) and the
 * page that owns the project switcher modal. Coordination through `shared` keeps the dependency
 * arrow one-directional (entities → shared ← pages).
 */
const channel = createEventChannel<[]>()

/** Open the project switcher modal. */
export const openProjectSwitcher = (): void => channel.publish()

/** Subscribe to switcher requests; returns an unsubscribe for teardown/HMR. */
export function subscribeProjectSwitcher(listener: () => void): () => void {
  return channel.subscribe(listener)
}
