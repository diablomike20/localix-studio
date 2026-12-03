import type { RealtimeResource } from './resources'

/**
 * The Store's index is derived and written off the request path, so its "written" signal is an
 * in-process one, not a change on the core feed the relay reads. This turns it into the client
 * pokes: the listings re-read once an install job moves or a sync lands, and the sources list
 * re-reads when a source moves. Returns the stop.
 */
export function startStorePokes(deps: {
  store: {
    subscribe(listener: () => void): () => void
    subscribeSources(listener: () => void): () => void
  }
  userId: string
  publish(userId: string, resources: RealtimeResource[]): void
}): () => void {
  const stops = [
    deps.store.subscribe(() => deps.publish(deps.userId, ['store'])),
    deps.store.subscribeSources(() => deps.publish(deps.userId, ['store-sources'])),
  ]
  return () => {
    for (const stop of stops) stop()
  }
}
