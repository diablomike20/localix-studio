/**
 * Localix's MCP server on MCP's streamable HTTP transport (spec 2025-06-18), as a Hono sub-app the
 * composition root mounts (at `/mcp`).
 *
 * POST carries one JSON-RPC message; a request is answered with one JSON body, a notification or
 * a response with 202. No server-sent stream is offered: the server sends no requests or
 * notifications of its own, so GET is 405, and it keeps no session, so DELETE is 405 too.
 *
 * Every request must carry `Authorization: Bearer <token>`, the token the host made for this
 * process and handed only to localixd. A request with an `Origin` header is refused: a harness is
 * not a browser, and a web page must not reach the tools through DNS rebinding.
 */
import { timingSafeEqual } from 'node:crypto'

import { Hono, type Context } from 'hono'

import {
  MCP_CWD_HEADER,
  MCP_SUPPORTED_VERSIONS,
  type McpCaller,
  type McpToolset,
} from './contracts'
import {
  JSON_RPC,
  handleMcpMessage,
  isRequest,
  rpcError,
  type InFlight,
  type McpServerInfo,
} from './protocol'

export interface McpServerRoutesOptions {
  toolset: McpToolset
  /** The bearer token every request must carry. */
  token: string
  server?: McpServerInfo
}

const DEFAULT_SERVER: McpServerInfo = { name: 'localix', version: '0' }

function sameToken(header: string | undefined, token: string): boolean {
  const given = Buffer.from(header?.startsWith('Bearer ') ? header.slice(7) : '')
  const wanted = Buffer.from(token)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

function callerOf(c: Context): McpCaller {
  const cwd = c.req.header(MCP_CWD_HEADER)?.trim()
  return cwd ? { cwd } : {}
}

export function createMcpServerRoutes(options: McpServerRoutesOptions): Hono {
  if (!options.token) throw new Error('the MCP server needs a token')
  const inFlight: InFlight = new Map()
  const app = new Hono()

  // A refusal before the message is read says why as a JSON-RPC error with no id, which is the
  // body the transport allows beside the status.
  const refuse = (message: string) => rpcError(null, JSON_RPC.invalidRequest, message)
  app.use('*', async (c, next) => {
    if (c.req.header('origin')) return c.json(refuse('a browser origin is not allowed'), 403)
    if (!sameToken(c.req.header('authorization'), options.token))
      return c.json(refuse('unauthorized'), 401, { 'WWW-Authenticate': 'Bearer' })
    const version = c.req.header('mcp-protocol-version')
    if (version && !MCP_SUPPORTED_VERSIONS.includes(version))
      return c.json(refuse(`unsupported MCP protocol version "${version}"`), 400)
    return next()
  })

  app.get('/', (c) => c.body(null, 405, { Allow: 'POST' }))
  app.delete('/', (c) => c.body(null, 405, { Allow: 'POST' }))

  app.post('/', async (c) => {
    let message: unknown
    try {
      message = await c.req.json()
    } catch {
      return c.json(rpcError(null, JSON_RPC.parseError, 'the body is not JSON'), 400)
    }
    // Batches left the protocol in 2025-06-18.
    if (Array.isArray(message))
      return c.json(rpcError(null, JSON_RPC.invalidRequest, 'batches are not supported'), 400)
    const response = await handleMcpMessage(message, {
      toolset: options.toolset,
      caller: callerOf(c),
      server: options.server ?? DEFAULT_SERVER,
      inFlight,
      signal: c.req.raw.signal,
    })
    if (!response) return c.body(null, 202)
    return c.json(response, isRequest(message) || !('error' in response) ? 200 : 400)
  })

  return app
}
