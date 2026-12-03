/**
 * ONE CHAT VIEW over the realtime socket: the shared Localix Code chat page, whose core runs in the
 * API (`features/localixd/host.ts`), drawn in a Studio pane.
 *
 * The page's intents go up as `chat.page` requests; the core's messages come down as `c` frames
 * and Studio's commands (open a file, show a diff, copy) as `x` frames, both addressed to this
 * view. A socket that comes back says `ready` again, so the core sends a fresh snapshot: the
 * server forgot the view when the socket dropped.
 */
import { decodeHostMessage } from '@localix-ai/code-contracts'
import { createPageStore, type PageStore, type Saved } from '@localix-ai/code-ui'
import type { StudioCommand } from '@localixai/api/localixd-bridge'
import { splitAddressed } from '@localixai/api/ws-frame'

import { eventSocket } from '@/shared/api/eventSocket'

export interface ChatViewOptions {
  /** The project whose window draws the view: its chats start in that project's folder. */
  readonly project?: string | null
  /** What the page kept of itself last time (its route, drafts and flags), or null. */
  readonly saved: Saved | null
  readonly save: (saved: Saved) => void
  /** A command the chat asks Studio to carry out. */
  readonly onCommand: (command: StudioCommand) => void
  /** A request the socket could not deliver. */
  readonly onError: (error: unknown) => void
}

export interface ChatView {
  readonly store: PageStore
  /** Ends the view; `returns` when the same view will be opened again (a moved tab). */
  readonly dispose: (returns: boolean) => void
}

/** The JSON of a frame addressed to `view`, or null when it is another view's. */
function payloadFor(view: string, payload: string): unknown {
  const addressed = splitAddressed(payload)
  if (addressed === null || addressed.address !== view) return null
  try {
    return JSON.parse(addressed.json) as unknown
  } catch {
    return null
  }
}

export function openChatView(view: string, options: ChatViewOptions): ChatView {
  const send = (message: unknown): void => {
    const project = options.project ? { project: options.project } : {}
    eventSocket.request({ t: 'chat.page', view, ...project, message }).catch(options.onError)
  }
  const store = createPageStore({ post: send, saved: options.saved, save: options.save })
  const stops = [
    eventSocket.onFrame('c', (payload) => {
      const message = decodeHostMessage(payloadFor(view, payload))
      if (message) store.receive(message)
    }),
    eventSocket.onFrame('x', (payload) => {
      const command = payloadFor(view, payload)
      if (command !== null && typeof command === 'object')
        options.onCommand(command as StudioCommand)
    }),
    eventSocket.onReconnect(() => send({ type: 'ready' })),
  ]
  send({ type: 'ready' })
  return {
    store,
    dispose(returns) {
      for (const stop of stops.splice(0)) stop()
      eventSocket.request({ t: 'chat.closed', view, returns }).catch(() => undefined)
    },
  }
}
