import type {
  AgentTool,
  MiniAppContext,
  MiniAppRegistration,
} from '@localixai/mini-app-sdk/backend'

import { isRecord } from '../../lib/record'
import { withAppViewResults } from './native-app-view'
import type { BackendSubsystem } from '../ext/subsystem-contrib'

/**
 * Structural shaping of whatever a native mini app's `register()` returns into the real runtime
 * shapes. Native mini apps are TRUSTED but untyped JS, so every exported value is structurally
 * validated here before use.
 */

export interface NativeModuleExports {
  register?: (ctx: MiniAppContext) => RegisterResult | Promise<RegisterResult>
}

export type RegisterResult = MiniAppRegistration | undefined

/** Structural check that an exported value looks like a `BackendSubsystem`. */
function looksLikeBackendSubsystem(s: unknown): s is BackendSubsystem {
  return isRecord(s) && typeof s.id === 'string' && s.id.length > 0
}

/** Coerce a register() `backend` field (one or many) into a validated array. */
export function asBackendSubsystemArray(value: unknown): BackendSubsystem[] {
  if (Array.isArray(value)) return value.filter(looksLikeBackendSubsystem)
  if (looksLikeBackendSubsystem(value)) return [value]
  return []
}

/** Structural check that an exported value looks like an AgentTool. */
function looksLikeTool(t: unknown): t is AgentTool {
  if (!isRecord(t)) return false
  return (
    typeof t.name === 'string' &&
    typeof t.description === 'string' &&
    Boolean(t.inputSchema) &&
    typeof (t as { execute?: unknown }).execute === 'function'
  )
}

/** Name an offered app view to the model (`native-app-view.ts`). */
function normalizeTool(t: AgentTool): AgentTool {
  return { ...t, execute: withAppViewResults(t) }
}

export function asToolArray(value: unknown): AgentTool[] {
  if (Array.isArray(value))
    return value.flatMap((t) => (looksLikeTool(t) ? [normalizeTool(t)] : []))
  if (looksLikeTool(value)) return [normalizeTool(value)]
  return []
}
