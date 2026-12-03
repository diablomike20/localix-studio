import type { WorkspaceEvent } from '@localixai/api/client'

import { apiFailure } from '../internal'
import { parseFrame, splitAddressed } from '../frameParser'
import { emitRealtimeDiagnostic } from './observers'
import { settlePending } from './refcount'
import { frameHandlers, workspaceHandlers } from './subscription'

/**
 * Route one wire frame to its consumers.
 *
 * Wire frames are newline-delimited text — the server reuses its once-serialized event JSON
 * without re-stringifying:
 *
 *   workspace: "w\n<projectId or empty>\n<event-json>"
 *   chat:      "c\n<viewId>\n<message>", "x\n<viewId>\n<command>"   (`features/chat`, by tag)
 *   mini app:  "<tag>\n<payload-json>"
 *   rpc:       "r\n{"id","ok","result"|"error","code","status"}"
 *
 * A handler that throws is isolated and reported: one feature's bug must not cost every other
 * consumer the frame.
 */
export function dispatchFrame(raw: string): void {
  const frame = parseFrame(raw)
  if (!frame) return rejectEnvelope(raw)
  if (frame.kind === 'frame') {
    return frame.tag === WORKSPACE_FRAME
      ? dispatchWorkspace(frame.json)
      : dispatchExtension(frame.tag, frame.json)
  }
  settleRpcResponse(frame.json)
}

/**
 * A malformed session envelope means the client and server disagree about the realtime
 * contract. Never stay connected while silently discarding the whole chat stream: reconnect and
 * let the authoritative REST reconciliation repair the view.
 */
function rejectEnvelope(raw: string): void {
  emitRealtimeDiagnostic({
    kind: 'frame.envelope.invalid',
    severity: 'error',
    summary: 'Realtime frame was rejected',
    message: 'An invalid realtime frame was ignored.',
    attributes: { channel: raw.slice(0, 1) === WORKSPACE_FRAME ? 'workspace' : 'unknown' },
  })
}

const WORKSPACE_FRAME = 'w'

function dispatchWorkspace(payload: string): void {
  const addressed = splitAddressed(payload)
  let event: WorkspaceEvent
  try {
    if (!addressed) throw new Error('no project address')
    event = JSON.parse(addressed.json) as WorkspaceEvent
  } catch {
    return rejectEnvelope(`${WORKSPACE_FRAME}
${payload}`)
  }
  const projectId = addressed.address || null
  for (const handler of workspaceHandlers) {
    try {
      handler(projectId, event)
    } catch (err) {
      console.error('[eventSocket] workspace handler threw', err)
      emitRealtimeDiagnostic({
        kind: 'handler.workspace',
        severity: 'error',
        summary: 'Workspace update handler failed',
        message: 'One workspace update could not be applied.',
        attributes: { event: event.type },
        error: err,
      })
    }
  }
}

function dispatchExtension(tag: string, json: string): void {
  const handlers = frameHandlers.get(tag)
  if (!handlers) return
  for (const handler of handlers) {
    try {
      handler(json)
    } catch (err) {
      console.error('[eventSocket] frame handler threw', err)
      emitRealtimeDiagnostic({
        kind: 'handler.extension',
        severity: 'error',
        summary: 'Extension stream handler failed',
        message: 'One extension realtime update could not be applied.',
        attributes: { frameTag: tag },
        error: err,
      })
    }
  }
}

interface RpcResponse {
  id: string
  ok: boolean
  result?: unknown
  error?: string
  code?: string | null
  status?: number
}

function rejectRpcResponse(error?: unknown): void {
  emitRealtimeDiagnostic({
    kind: 'frame.rpc.invalid',
    severity: 'error',
    summary: 'Realtime response was rejected',
    message: 'An invalid RPC response was ignored.',
    ...(error === undefined ? {} : { error }),
  })
}

function settleRpcResponse(json: string): void {
  let msg: RpcResponse
  try {
    msg = JSON.parse(json)
  } catch (error) {
    return rejectRpcResponse(error)
  }
  if (!msg || typeof msg.id !== 'string' || typeof msg.ok !== 'boolean') return rejectRpcResponse()
  const pending = settlePending(msg.id)
  if (!pending) return
  if (msg.ok) pending.resolve(msg.result)
  // Same classification as HTTP: a request that failed over the socket is the same failure to the
  // person who made it, and `Request failed` was never a sentence anyone could act on.
  else pending.reject(apiFailure(msg.error, msg.status ?? 400, msg.code ?? null))
}
