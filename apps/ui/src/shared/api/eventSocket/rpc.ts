import { ApiError } from '../internal'
import { emitRpcRequestEvent } from './observers'
import { pendingRequests, release, settlePending } from './refcount'
import { conn, isOpen } from './state'
import { retain } from './transport'

/**
 * Client→server RPC over the same socket (send message, HITL respond/dismiss…). Each request
 * carries a correlation id; the server replies with an `r` frame that `dispatch.ts` settles.
 */

const REQUEST_TIMEOUT_MS = 30_000

// Cancellation is matched by NAME (`error.name === 'AbortError'`), the platform's own abort shape.
const ABORT_MESSAGE = 'Realtime request was aborted'

const RPC_ATTRIBUTE_KEYS = [
  'projectId',
  'terminalId',
  'commandId',
  'miniAppName',
  'action',
] as const

/** The scalar identifiers instrumentation may see — never the payload itself. */
function rpcAttributes(
  payload: Record<string, unknown>,
): Record<string, string | number | boolean | null> {
  const attributes: Record<string, string | number | boolean | null> = {}
  for (const key of RPC_ATTRIBUTE_KEYS) {
    const value = payload[key]
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      attributes[key] = typeof value === 'string' ? value.slice(0, 240) : value
    }
  }
  return attributes
}

export function request<T = unknown>(
  payload: Record<string, unknown>,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<T> {
  retain()
  const id = `q${++conn.nextRequestId}`
  const operation = typeof payload.t === 'string' ? payload.t : 'unknown'
  const startedAt = Date.now()
  const attributes = rpcAttributes(payload)
  return new Promise<T>((resolve, reject) => {
    if (options?.signal?.aborted) {
      release()
      reject(new DOMException(ABORT_MESSAGE, 'AbortError'))
      return
    }
    const cancel = (error: unknown) => {
      if (!pendingRequests.has(id)) return
      conn.outbound = conn.outbound.filter((item) => item !== text)
      if (isOpen(conn.socket))
        conn.socket.send(JSON.stringify({ id: `cancel:${id}`, t: 'cancel', requestId: id }))
      const pending = settlePending(id)
      if (!pending) return
      pending.reject(error)
    }
    const timer = setTimeout(
      () => cancel(new ApiError('The server did not answer in time.', 0, 'ws_timeout')),
      options?.timeoutMs ?? REQUEST_TIMEOUT_MS,
    )
    const observe = (phase: 'succeeded' | 'failed' | 'cancelled', error?: unknown) =>
      emitRpcRequestEvent({
        phase,
        traceId: id,
        operation,
        ts: Date.now(),
        durationMs: Date.now() - startedAt,
        attributes,
        ...(phase === 'succeeded' ? {} : { error }),
      })
    const observedResolve = (value: unknown) => {
      observe('succeeded')
      resolve(value as T)
    }
    const observedReject = (error: unknown) => {
      observe(error instanceof Error && error.name === 'AbortError' ? 'cancelled' : 'failed', error)
      reject(error)
    }
    pendingRequests.set(id, { resolve: observedResolve, reject: observedReject, timer })
    emitRpcRequestEvent({ phase: 'started', traceId: id, operation, ts: startedAt, attributes })
    const text = JSON.stringify({ ...payload, id })
    if (isOpen(conn.socket)) conn.socket.send(text)
    else conn.outbound.push(text)
    options?.signal?.addEventListener(
      'abort',
      () => cancel(new DOMException(ABORT_MESSAGE, 'AbortError')),
      {
        once: true,
      },
    )
  })
}
