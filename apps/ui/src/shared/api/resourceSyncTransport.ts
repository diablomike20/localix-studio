import { eventSocket } from './eventSocket'
import { resourceSync } from './resourceSync'

type Socket = Pick<
  typeof eventSocket,
  'onConnected' | 'onDisconnect' | 'onWorkspaceEvent' | 'isConnected'
>
type Sync = Pick<typeof resourceSync, 'connected' | 'disconnected' | 'invalidate'>

/**
 * The socket is the only delivery channel. The server replays nothing to a new socket, so every
 * open re-reads everything a surface shows; while open, a `resources.changed` poke re-reads what
 * it names.
 */
export function startResourceSyncTransport(
  socket: Socket = eventSocket,
  sync: Sync = resourceSync,
): () => void {
  const opened = () => sync.connected()
  const offConnected = socket.onConnected(opened)
  const offDisconnected = socket.onDisconnect(() => sync.disconnected())
  const offEvent = socket.onWorkspaceEvent((_projectId, event) => {
    if (event.type === 'resources.changed') sync.invalidate(event.resources)
  })
  if (socket.isConnected()) opened()
  return () => {
    offEvent()
    offConnected()
    offDisconnected()
    sync.disconnected()
  }
}
