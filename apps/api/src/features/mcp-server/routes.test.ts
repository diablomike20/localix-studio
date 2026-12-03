import { describe, expect, it } from 'bun:test'

import { MCP_CWD_HEADER, type McpCaller, type McpToolset } from './contracts'
import { createMcpServerRoutes } from './routes'

const TOKEN = 'secret-token'

/** One tool, `echo`, that answers its text and records who called it; `hang` waits for a cancel. */
function toolset() {
  const callers: McpCaller[] = []
  let hangStarted!: () => void
  const hanging = new Promise<void>((resolve) => (hangStarted = resolve))
  const set: McpToolset = {
    list: () => [
      {
        name: 'notes__echo',
        description: 'Echo the text.',
        inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
        annotations: { readOnlyHint: true },
      },
    ],
    async call(caller, name, args, signal) {
      callers.push(caller)
      if (name === 'notes__hang')
        return new Promise((resolve) => {
          hangStarted()
          signal.addEventListener('abort', () =>
            resolve({ content: [{ type: 'text', text: 'stopped' }], isError: true }),
          )
        })
      if (name !== 'notes__echo') return null
      return { content: [{ type: 'text', text: String(args.text) }] }
    },
    instructions: () => 'Use notes__echo to echo.',
    prompts: {
      list: () => [{ name: 'notes__jot', description: 'Jot a note.' }],
      get: (_caller, name, args) =>
        name === 'notes__jot'
          ? {
              messages: [
                { role: 'user', content: { type: 'text', text: `jot ${args.arguments}` } },
              ],
            }
          : null,
    },
  }
  return { set, callers, hanging }
}

function server() {
  const t = toolset()
  const app = createMcpServerRoutes({
    toolset: t.set,
    token: TOKEN,
    server: { name: 'localix', version: '1' },
  })
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    app.request('/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...headers,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  return { app, post, callers: t.callers, hanging: t.hanging }
}

const rpc = (id: number, method: string, params?: unknown) => ({
  jsonrpc: '2.0',
  id,
  method,
  ...(params ? { params } : {}),
})

describe('the MCP server a harness reaches Localix through', () => {
  it('initializes on the client’s revision, with its capabilities and the instructions', async () => {
    const s = server()
    const response = await s.post(rpc(1, 'initialize', { protocolVersion: '2025-06-18' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-06-18',
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: 'localix', version: '1' },
        instructions: 'Use notes__echo to echo.',
      },
    })
  })

  it('announces prompts only when the toolset has them', async () => {
    const { prompts: _, ...withoutPrompts } = toolset().set
    const app = createMcpServerRoutes({ toolset: withoutPrompts, token: TOKEN })
    const response = await app.request('/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(rpc(1, 'initialize', { protocolVersion: '2025-06-18' })),
    })
    expect(
      ((await response.json()) as { result: { capabilities: unknown } }).result.capabilities,
    ).toEqual({ tools: { listChanged: false } })
    const list = await app.request('/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(rpc(2, 'prompts/list')),
    })
    expect(((await list.json()) as { error: { code: number } }).error.code).toBe(-32601)
  })

  it('answers a revision it does not speak with its own', async () => {
    const response = await server().post(rpc(1, 'initialize', { protocolVersion: '1999-01-01' }))
    expect(
      ((await response.json()) as { result: { protocolVersion: string } }).result.protocolVersion,
    ).toBe('2025-06-18')
  })

  it('takes a notification with 202 and no body', async () => {
    const response = await server().post({ jsonrpc: '2.0', method: 'notifications/initialized' })
    expect(response.status).toBe(202)
    expect(await response.text()).toBe('')
  })

  it('lists the tools and calls one, telling the toolset where the call runs', async () => {
    const s = server()
    const listed = (await (await s.post(rpc(2, 'tools/list'))).json()) as {
      result: { tools: Array<{ name: string }> }
    }
    expect(listed.result.tools.map((tool) => tool.name)).toEqual(['notes__echo'])
    const called = await s.post(
      rpc(3, 'tools/call', { name: 'notes__echo', arguments: { text: 'hi' } }),
      { [MCP_CWD_HEADER]: '/work/app' },
    )
    expect(await called.json()).toEqual({
      jsonrpc: '2.0',
      id: 3,
      result: { content: [{ type: 'text', text: 'hi' }] },
    })
    expect(s.callers.at(-1)).toEqual({ cwd: '/work/app' })
  })

  it('lists the prompts and gets one with its arguments', async () => {
    const s = server()
    const listed = (await (await s.post(rpc(20, 'prompts/list'))).json()) as {
      result: { prompts: Array<{ name: string }> }
    }
    expect(listed.result.prompts.map((prompt) => prompt.name)).toEqual(['notes__jot'])
    const got = await s.post(
      rpc(21, 'prompts/get', { name: 'notes__jot', arguments: { arguments: 'milk' } }),
    )
    expect(await got.json()).toEqual({
      jsonrpc: '2.0',
      id: 21,
      result: { messages: [{ role: 'user', content: { type: 'text', text: 'jot milk' } }] },
    })
  })

  it('answers an unknown prompt and arguments that are not strings with invalid params', async () => {
    const s = server()
    for (const params of [
      { name: 'nope' },
      {},
      { name: 'notes__jot', arguments: { arguments: 3 } },
      { name: 'notes__jot', arguments: 'milk' },
    ]) {
      const body = (await (await s.post(rpc(22, 'prompts/get', params))).json()) as {
        error: { code: number }
      }
      expect(body.error.code).toBe(-32602)
    }
  })

  it('answers an unknown tool and an unknown method with protocol errors', async () => {
    const s = server()
    const unknownTool = (await (await s.post(rpc(4, 'tools/call', { name: 'nope' }))).json()) as {
      error: { code: number }
    }
    expect(unknownTool.error.code).toBe(-32602)
    const unknownMethod = (await (await s.post(rpc(5, 'resources/list'))).json()) as {
      error: { code: number }
    }
    expect(unknownMethod.error.code).toBe(-32601)
  })

  it('stops a call the client cancels', async () => {
    const s = server()
    const pending = s.post(rpc(6, 'tools/call', { name: 'notes__hang' }))
    await s.hanging
    await s.post({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 6 } })
    expect(
      ((await (await pending).json()) as { result: { isError: boolean } }).result.isError,
    ).toBe(true)
  })

  it('refuses a request without the token, from a browser origin, or on another revision', async () => {
    const s = server()
    expect((await s.post(rpc(7, 'ping'), { Authorization: 'Bearer wrong' })).status).toBe(401)
    expect((await s.post(rpc(7, 'ping'), { Origin: 'https://evil.example' })).status).toBe(403)
    expect((await s.post(rpc(7, 'ping'), { 'MCP-Protocol-Version': '1999-01-01' })).status).toBe(
      400,
    )
    expect((await s.post(rpc(7, 'ping'))).status).toBe(200)
  })

  it('says why it refused, as a JSON-RPC error with no id, as the transport allows', async () => {
    const s = server()
    const refused: Record<string, string>[] = [
      { Authorization: 'Bearer wrong' },
      { Origin: 'https://evil.example' },
      { 'MCP-Protocol-Version': '1999-01-01' },
    ]
    for (const headers of refused) {
      const body = (await (await s.post(rpc(7, 'ping'), headers)).json()) as Record<string, unknown>
      expect(body).toEqual({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: expect.any(String) },
      })
    }
  })

  it('refuses a body that is not JSON, a batch, and offers no stream', async () => {
    const s = server()
    expect((await s.post('{oops')).status).toBe(400)
    expect((await s.post([rpc(8, 'ping')])).status).toBe(400)
    const get = await s.app.request('/', { headers: { Authorization: `Bearer ${TOKEN}` } })
    expect(get.status).toBe(405)
  })
})
