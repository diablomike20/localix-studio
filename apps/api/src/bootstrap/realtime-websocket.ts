import type { WebSocketHandler } from 'bun'

import { websocket } from '../features/realtime/ws'

/**
 * Bun's handler for the realtime socket (`/rpc/ws`), set here once so every host (index.ts, the
 * desktop shell) passes the same one through `runtime.websocket`. Annotated with Bun's own handler
 * type: hono/bun's inferred type is not portable in emitted declarations (TS2883).
 */
export const realtimeWebSocket: WebSocketHandler<unknown> =
  websocket as unknown as WebSocketHandler<unknown>
