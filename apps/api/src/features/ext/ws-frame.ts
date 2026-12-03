/**
 * The SINGLE owner of the multiplexed `/rpc/ws` wire-frame envelope.
 *
 * The parsing counterpart of the framing producers beside it: `realtime/ws.ts` writes core's
 * frames and `ws-frame-registry.ts` writes `<frameTag>\n<data>` for every stream a mini app
 * subsystem contributes. The client IMPORTS this leaf (`@localixai/api/ws-frame` →
 * `apps/ui/src/shared/api/frameParser.ts`) rather than restating it.
 *
 * Every frame is one leading tag character, a newline, and the payload:
 *   rpc:       "r\n<response-json>"
 *   journal:   "n\n<inbox-change-json>"
 *   workspace: "w\n<projectId, or empty for the user's own>\n<event-json>"
 *   chat:      "c\n<view>\n<host-message-json>" (the shared chat's core → its page)
 *   command:   "x\n<view>\n<studio-command-json>" (the chat page asking Studio to act)
 *   frame:     "<tag>\n<payload>" — a mini app subsystem's live stream; its tag is any other
 *              single character (`RESERVED_FRAME_TAGS` in the mini app SDK refuses core's).
 *
 * Only the envelope is split here; `JSON.parse` is the caller's, so the offset arithmetic is unit
 * testable alone and the module stays dependency-free (a browser and Bun both load it). JSON never
 * holds a raw newline, so splitting on the first newlines is safe.
 */

const RPC_FRAME = 'r'

export type ParsedFrame =
  | { kind: 'rpc'; json: string }
  | { kind: 'frame'; tag: string; json: string }

export function parseFrame(raw: string): ParsedFrame | null {
  const nl = raw.indexOf('\n')
  if (nl !== 1) return null // the tag is exactly one character followed by '\n'
  const tag = raw.slice(0, 1)
  const json = raw.slice(nl + 1)
  return tag === RPC_FRAME ? { kind: 'rpc', json } : { kind: 'frame', tag, json }
}

/**
 * The payload of a frame addressed to something (`w`, `c`, `x`): its address and its JSON. Null
 * when the payload has no address line.
 */
export function splitAddressed(payload: string): { address: string; json: string } | null {
  const nl = payload.indexOf('\n')
  return nl === -1 ? null : { address: payload.slice(0, nl), json: payload.slice(nl + 1) }
}
