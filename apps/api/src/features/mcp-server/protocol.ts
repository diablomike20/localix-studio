/**
 * MCP's JSON-RPC 2.0 messages, answered without I/O: one message in, its response out (or none,
 * for a notification or a response). The transport (`routes.ts`) owns HTTP; this owns the meaning.
 *
 * Methods served: `initialize`, `ping`, `tools/list`, `tools/call`, and `prompts/list` and
 * `prompts/get` when the toolset has prompts; notifications taken:
 * `notifications/initialized`, `notifications/cancelled`. Everything else is "method not found".
 */
import {
  MCP_PROTOCOL_VERSION,
  MCP_SUPPORTED_VERSIONS,
  type McpCaller,
  type McpPromptSet,
  type McpToolset,
} from './contracts'

export const JSON_RPC = {
  parseError: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internalError: -32603,
} as const

type Id = string | number

export type JsonRpcResponse =
  | { jsonrpc: '2.0'; id: Id; result: unknown }
  | { jsonrpc: '2.0'; id: Id | null; error: { code: number; message: string } }

export interface McpServerInfo {
  name: string
  version: string
}

/** Requests in flight by id, so `notifications/cancelled` can stop one. */
export type InFlight = Map<Id, AbortController>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isId = (value: unknown): value is Id =>
  typeof value === 'string' || (typeof value === 'number' && Number.isInteger(value))

export const rpcError = (id: Id | null, code: number, message: string): JsonRpcResponse => ({
  jsonrpc: '2.0',
  id,
  error: { code, message },
})

const ok = (id: Id, result: unknown): JsonRpcResponse => ({ jsonrpc: '2.0', id, result })

export interface McpContext {
  toolset: McpToolset
  caller: McpCaller
  server: McpServerInfo
  inFlight: InFlight
  /** Aborts when the HTTP request does: the client went away. */
  signal: AbortSignal
}

/** True when the message is a request (has an id), so it gets a response. */
export function isRequest(message: unknown): boolean {
  return isRecord(message) && typeof message.method === 'string' && isId(message.id)
}

export async function handleMcpMessage(
  message: unknown,
  context: McpContext,
): Promise<JsonRpcResponse | null> {
  if (!isRecord(message) || message.jsonrpc !== '2.0')
    return rpcError(null, JSON_RPC.invalidRequest, 'not a JSON-RPC 2.0 message')
  const { method, id } = message
  // A response to a request this server never sends, or a notification: nothing to answer.
  if (typeof method !== 'string') return null
  const params = isRecord(message.params) ? message.params : {}
  if (!isId(id)) {
    if (method === 'notifications/cancelled' && isId(params.requestId))
      context.inFlight.get(params.requestId)?.abort()
    return null
  }
  try {
    switch (method) {
      case 'initialize':
        return ok(id, await initialize(params, context))
      case 'ping':
        return ok(id, {})
      case 'tools/list':
        return ok(id, { tools: await context.toolset.list(context.caller) })
      case 'tools/call':
        return await callTool(id, params, context)
      case 'prompts/list':
        if (!context.toolset.prompts) break
        return ok(id, { prompts: await context.toolset.prompts.list(context.caller) })
      case 'prompts/get':
        if (!context.toolset.prompts) break
        return await getPrompt(id, params, context.toolset.prompts, context.caller)
      default:
        break
    }
    return rpcError(id, JSON_RPC.methodNotFound, `method "${method}" not found`)
  } catch (error) {
    return rpcError(id, JSON_RPC.internalError, error instanceof Error ? error.message : 'failed')
  }
}

async function initialize(params: Record<string, unknown>, context: McpContext) {
  const requested = params.protocolVersion
  const instructions = await context.toolset.instructions?.(context.caller)
  return {
    // The client's revision when this server speaks it, else this server's own (the spec's rule).
    protocolVersion:
      typeof requested === 'string' && MCP_SUPPORTED_VERSIONS.includes(requested)
        ? requested
        : MCP_PROTOCOL_VERSION,
    // The server sends no notifications, so neither list announces its changes.
    capabilities: {
      tools: { listChanged: false },
      ...(context.toolset.prompts ? { prompts: { listChanged: false } } : {}),
    },
    serverInfo: context.server,
    ...(instructions ? { instructions } : {}),
  }
}

async function callTool(
  id: Id,
  params: Record<string, unknown>,
  context: McpContext,
): Promise<JsonRpcResponse> {
  const name = params.name
  if (typeof name !== 'string' || !name)
    return rpcError(id, JSON_RPC.invalidParams, 'tools/call needs a tool name')
  if (params.arguments !== undefined && !isRecord(params.arguments))
    return rpcError(id, JSON_RPC.invalidParams, 'tool arguments must be an object')
  const controller = new AbortController()
  const stop = () => controller.abort()
  context.signal.addEventListener('abort', stop, { once: true })
  context.inFlight.set(id, controller)
  try {
    const result = await context.toolset.call(
      context.caller,
      name,
      (params.arguments as Record<string, unknown> | undefined) ?? {},
      controller.signal,
    )
    return result ? ok(id, result) : rpcError(id, JSON_RPC.invalidParams, `unknown tool "${name}"`)
  } finally {
    context.inFlight.delete(id)
    context.signal.removeEventListener('abort', stop)
  }
}

async function getPrompt(
  id: Id,
  params: Record<string, unknown>,
  prompts: McpPromptSet,
  caller: McpCaller,
): Promise<JsonRpcResponse> {
  const name = params.name
  if (typeof name !== 'string' || !name)
    return rpcError(id, JSON_RPC.invalidParams, 'prompts/get needs a prompt name')
  const args = params.arguments ?? {}
  if (!isRecord(args) || Object.values(args).some((value) => typeof value !== 'string'))
    return rpcError(id, JSON_RPC.invalidParams, 'prompt arguments must be an object of strings')
  const result = await prompts.get(caller, name, args as Record<string, string>)
  return result ? ok(id, result) : rpcError(id, JSON_RPC.invalidParams, `unknown prompt "${name}"`)
}
