/**
 * A MINI APP STARTS A TURN IN A PROJECT'S CHAT, AND THE AGENT ANSWERS THROUGH THE MINI APP'S TOOLS.
 *
 * One request, answered in three steps that each guard the next: CHECK the request (a message, a
 * well-formed key, and only tools THIS mini app registered — the host knows them from the load) →
 * FRAME it (where it came from and which tools answer it, so the model knows the person did not
 * type it) → DELIVER it into the localixd chat open in Studio for that project, as the person's next message. The
 * answer is an outcome, never a throw: a game waiting for the agent's move learns whether its wake
 * landed.
 */
import type { MiniAppWakeOutcome, MiniAppWakeRequest } from '@localixai/mini-app-sdk/backend'

import { agentToolName } from './tool-policy'

/** A wake is a notice, not a document: past this the agent is being handed a report to read. */
export const MINI_APP_WAKE_MESSAGE_MAX = 2_000
/** More than this is a suite rather than an answer, and every tool named stays on the wire. */
export const MINI_APP_WAKE_TOOLS_MAX = 6
const KEY_SHAPE = /^[\w.:-]{1,120}$/

type Checked =
  | { ok: true; message: string; tools: string[]; key?: string }
  | { ok: false; reason: string }

/** The request against the contract in `MiniAppWakeRequest`, and the tools this mini app owns. */
export function checkMiniAppWake(
  request: MiniAppWakeRequest,
  ownedTools: readonly string[],
): Checked {
  if (!request.userId?.trim() || !request.projectId?.trim())
    return { ok: false, reason: 'a wake needs the userId and the projectId whose chat it wakes' }
  const message = request.message?.trim() ?? ''
  if (!message) return { ok: false, reason: 'the message is empty' }
  if (message.length > MINI_APP_WAKE_MESSAGE_MAX)
    return {
      ok: false,
      reason: `the message is ${message.length} characters; a wake carries at most ${MINI_APP_WAKE_MESSAGE_MAX}`,
    }
  const tools = [...new Set(request.tools ?? [])]
  if (tools.length > MINI_APP_WAKE_TOOLS_MAX)
    return { ok: false, reason: `a wake names at most ${MINI_APP_WAKE_TOOLS_MAX} tools` }
  const foreign = tools.filter((tool) => !ownedTools.includes(tool))
  if (foreign.length > 0)
    return {
      ok: false,
      reason: `${foreign.join(', ')} ${foreign.length === 1 ? 'is not a tool' : 'are not tools'} of this mini app (${ownedTools.join(', ') || 'it registers none'})`,
    }
  if (request.key !== undefined && !KEY_SHAPE.test(request.key))
    return { ok: false, reason: 'the key allows letters, digits and .:_- up to 120 characters' }
  return { ok: true, message, tools, ...(request.key !== undefined ? { key: request.key } : {}) }
}

/**
 * The words the woken turn reads. The bracket line is the provenance a model cannot get from the
 * row's origin tag — it never sees that — so it says who sent it, that the person did not type it,
 * and what answers it.
 */
export function frameMiniAppWake(app: string, message: string, tools: readonly string[]): string {
  // Named as the agent sees them through Localix's MCP server.
  const names = tools.map((tool) => agentToolName(app, tool))
  const answer = names.length > 0 ? ` Answer with its tools: ${names.join(', ')}.` : ''
  return `[From the "${app}" mini app — sent by the app, not typed by the user.${answer}]\n\n${message}`
}

export interface MiniAppWakesDeps {
  /** Sends the text into the project's chat: false when Studio has none open for it. */
  deliver: (projectId: string, content: string) => boolean
}

/** How many wake keys are remembered, so a double click does not wake the chat twice. */
const KEYS_KEPT = 256

export function createMiniAppWakes(deps: MiniAppWakesDeps) {
  let ownedTools = new Map<string, readonly string[]>()
  const delivered = new Set<string>()
  return {
    /** The tools each loaded mini app registers, which its wakes may name. */
    recordTools(loaded: readonly { name: string; toolNames: readonly string[] }[]): void {
      const next = new Map<string, string[]>()
      for (const miniApp of loaded)
        next.set(miniApp.name, [
          ...new Set([...(next.get(miniApp.name) ?? []), ...miniApp.toolNames]),
        ])
      ownedTools = next
    },
    forMiniApp(miniAppName: string) {
      return async (request: MiniAppWakeRequest): Promise<MiniAppWakeOutcome> => {
        const checked = checkMiniAppWake(request, ownedTools.get(miniAppName) ?? [])
        if (!checked.ok) return { status: 'refused', reason: checked.reason }
        const once = checked.key === undefined ? null : `${miniAppName}:${checked.key}`
        if (once !== null && delivered.has(once)) return { status: 'delivered' }
        const content = frameMiniAppWake(miniAppName, checked.message, checked.tools)
        if (!deps.deliver(request.projectId, content))
          return { status: 'missed', reason: 'no chat is open in Studio for this project' }
        if (once !== null) {
          delivered.add(once)
          if (delivered.size > KEYS_KEPT) delivered.delete(delivered.values().next().value!)
        }
        return { status: 'delivered' }
      }
    },
  }
}
