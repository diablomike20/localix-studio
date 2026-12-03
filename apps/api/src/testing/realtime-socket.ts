/**
 * TEST SUPPORT — the realtime socket (`/rpc/ws`) over a REAL Bun server and a real WebSocket
 * client, so a test drives it the way a window does.
 *
 * Nothing here waits on a clock. A frame is awaited as the message that carries it; "this socket
 * got nothing" is proved by ORDER: a socket's frames arrive in the order the server sent them, so
 * once the reply to a later request has arrived, any frame sent before it has arrived too
 * ({@link RealtimeClient.settle}).
 */
import { websocket } from '../features/realtime/ws'

type Reply = Record<string, unknown>

/** A frame as the window splits it: its tag line, then the rest. */
export interface RealtimeFrame {
  tag: string
  lines: string[]
}

export interface RealtimeClient {
  /** Sends `{ id, ...body }` and resolves with the `r` frame that answers it. */
  rpc(body: Record<string, unknown>): Promise<Reply>
  /** Every non-reply frame received so far, in order. */
  readonly frames: RealtimeFrame[]
  /** Resolves with the first frame (already received or still to come) that matches. */
  frame(match: (frame: RealtimeFrame) => boolean): Promise<RealtimeFrame>
  /** Resolves once every frame the server sent before now has arrived (one round trip). */
  settle(): Promise<void>
  /** Closes the socket and resolves once the server has seen it close. */
  close(): Promise<void>
}

export interface RealtimeServer {
  /** Opens a socket; `user` rides the `x-user-id` header the request boundary reads. */
  connect(user?: string): Promise<RealtimeClient>
  stop(): Promise<void>
}

/** Serves `fetch` (an app with `/rpc/ws` mounted) on a loopback port the OS picks. */
export function serveRealtime(
  fetch: (request: Request, server: object) => Response | Promise<Response>,
): RealtimeServer {
  // The server rides as the app's env: Hono's Bun adapter upgrades the socket through it.
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: (request, bun) => fetch(request, bun),
    websocket,
  })
  const clients = new Set<RealtimeClient>()
  return {
    async connect(user) {
      const socket = new WebSocket(`ws://127.0.0.1:${server.port}/rpc/ws`, {
        headers: user ? { 'x-user-id': user } : {},
      } as unknown as string[])
      const client = openClient(socket)
      await new Promise<void>((resolve, reject) => {
        socket.addEventListener('open', () => resolve(), { once: true })
        socket.addEventListener('error', () => reject(new Error('the socket did not open')), {
          once: true,
        })
      })
      clients.add(client)
      return client
    },
    async stop() {
      for (const client of clients) await client.close()
      await server.stop(true)
    },
  }
}

function openClient(socket: WebSocket): RealtimeClient {
  const frames: RealtimeFrame[] = []
  const replies = new Map<string, (reply: Reply) => void>()
  const waiters: {
    match: (frame: RealtimeFrame) => boolean
    resolve: (f: RealtimeFrame) => void
  }[] = []
  let closed: Promise<void> | null = null
  let nextId = 0

  socket.addEventListener('message', (event) => {
    const [tag = '', ...lines] = String(event.data).split('\n')
    if (tag === 'r') {
      const reply = JSON.parse(lines.join('\n')) as Reply
      replies.get(String(reply.id))?.(reply)
      replies.delete(String(reply.id))
      return
    }
    const frame = { tag, lines }
    frames.push(frame)
    for (const waiter of waiters.splice(0)) {
      if (waiter.match(frame)) waiter.resolve(frame)
      else waiters.push(waiter)
    }
  })

  const rpc = (body: Record<string, unknown>) => {
    const id = `q${++nextId}`
    return new Promise<Reply>((resolve) => {
      replies.set(id, resolve)
      socket.send(JSON.stringify({ id, ...body }))
    })
  }

  return {
    rpc,
    frames,
    frame(match) {
      const seen = frames.find(match)
      if (seen) return Promise.resolve(seen)
      return new Promise((resolve) => waiters.push({ match, resolve }))
    },
    async settle() {
      // Any command answers exactly once; an unknown one costs the server nothing.
      await rpc({ t: 'test.settle' })
    },
    close() {
      if (closed) return closed
      closed = new Promise<void>((resolve) => {
        if (socket.readyState === WebSocket.CLOSED) return resolve()
        socket.addEventListener('close', () => resolve(), { once: true })
        socket.close()
      })
      return closed
    },
  }
}

/** The JSON body of a workspace frame `w\n<project>\n<json>`, with its project. */
export function workspaceFrame(frame: RealtimeFrame): { project: string; event: unknown } {
  return { project: frame.lines[0] ?? '', event: JSON.parse(frame.lines.slice(1).join('\n')) }
}
