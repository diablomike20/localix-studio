import { describe, expect, it } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  defineAgentTool,
  type AgentTool,
  type MiniAppContext,
} from '@localixai/mini-app-sdk/backend'
import { z } from 'zod'

import { createMcpServerRoutes } from '../features/mcp-server/routes'
import { emptyLoadedMiniApps, type LoadedMiniApps } from '../features/mini-apps/loader-contract'
import { createMiniAppMcpToolset, scopeFor, type LoadedScope } from './mini-app-mcp'

const move = defineAgentTool({
  name: 'move',
  label: 'Move',
  description: 'Play a move.',
  inputSchema: z.object({ cell: z.number().int() }),
  async execute(_id, input, _signal, _update, context) {
    return {
      content: `played ${input.cell} in ${context?.project?.id ?? 'no project'}`,
      details: { cell: input.cell },
    }
  },
}) as AgentTool

const peek = defineAgentTool({
  name: 'peek',
  description: 'Read the board.',
  inputSchema: z.object({}),
  mutates: false,
  async execute() {
    throw new Error('board missing')
  },
}) as AgentTool

function scope(projectId: string, cwd: string, tools: AgentTool[], guide?: string): LoadedScope {
  const loaded = emptyLoadedMiniApps()
  loaded.tools = tools.map((tool) => ({ app: 'game', tool, ctx: {} as MiniAppContext }))
  loaded.loaded = [{ name: 'game', scope: 'global', description: 'A board game.', toolNames: [] }]
  if (guide) loaded.guides = [{ app: 'game', file: guide }]
  return { projectId, cwd, loaded }
}

const signal = new AbortController().signal

describe('the mini apps as the MCP server’s tools', () => {
  it('names each tool by its app and describes its input as JSON Schema', async () => {
    const toolset = createMiniAppMcpToolset(() => [scope('', '/home', [move, peek])])
    const tools = await toolset.list({})
    expect(tools.map((tool) => tool.name)).toEqual(['game__move', 'game__peek'])
    expect(tools[0]).toMatchObject({
      title: 'Move',
      inputSchema: { type: 'object', properties: { cell: { type: 'integer' } } },
      annotations: { readOnlyHint: false },
    })
    expect(JSON.stringify(tools[0]!.inputSchema)).not.toContain(String(Number.MAX_SAFE_INTEGER))
    expect(tools[1]!.annotations).toMatchObject({ readOnlyHint: true })
  })

  it('runs a call in the project holding the caller’s folder, details as structured content', async () => {
    const toolset = createMiniAppMcpToolset(() => [
      scope('', '/home', [move]),
      scope('p1', '/work/a', [move]),
    ])
    expect(await toolset.call({ cwd: '/work/a/src' }, 'game__move', { cell: 4 }, signal)).toEqual({
      content: [{ type: 'text', text: 'played 4 in p1' }],
      structuredContent: { cell: 4 },
    })
    expect(await toolset.call({}, 'game__move', { cell: 4 }, signal)).toMatchObject({
      content: [{ type: 'text', text: 'played 4 in no project' }],
    })
  })

  it('answers bad arguments and a throwing tool as tool errors the model reads', async () => {
    const toolset = createMiniAppMcpToolset(() => [scope('', '/home', [move, peek])])
    const bad = await toolset.call({}, 'game__move', { cell: 'centre' }, signal)
    expect(bad?.isError).toBe(true)
    expect(bad?.content[0]).toMatchObject({ text: expect.stringContaining('Invalid arguments') })
    expect(await toolset.call({}, 'game__peek', {}, signal)).toEqual({
      content: [{ type: 'text', text: 'board missing' }],
      isError: true,
    })
    expect(await toolset.call({}, 'game__gone', {}, signal)).toBeNull()
  })

  it('serves the tools of the project holding the caller’s folder, else the global ones', () => {
    const scopes = [
      scope('', '/home', []),
      scope('p1', '/work/a', []),
      scope('p2', '/work/a/b', []),
    ]
    expect(scopeFor(scopes, '/work/a/b/src')?.projectId).toBe('p2')
    expect(scopeFor(scopes, '/work/a')?.projectId).toBe('p1')
    expect(scopeFor(scopes, '/work/ab')?.projectId).toBe('')
    expect(scopeFor(scopes, undefined)?.projectId).toBe('')
  })

  it('lists the apps in the instructions and serves their guides', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mini-app-mcp-'))
    try {
      const guide = join(dir, 'guide.md')
      await writeFile(guide, '# Game\nMove with game__move.')
      const toolset = createMiniAppMcpToolset(() => [scope('', '/home', [move], guide)])
      expect(await toolset.instructions?.({})).toContain('- game: A board game. (read its guide')
      const read = await toolset.call({}, 'mini_app_guide', { app: 'game' }, signal)
      expect(read?.content).toEqual([{ type: 'text', text: '# Game\nMove with game__move.' }])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

/** The server a harness reaches, over HTTP, with the scopes the backend host loaded last. */
function mcpServer(scopes: () => readonly LoadedScope[]) {
  const app = createMcpServerRoutes({ toolset: createMiniAppMcpToolset(scopes), token: 't' })
  let id = 0
  return async (method: string, params?: unknown, cwd?: string) => {
    const response = await app.request('/', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer t',
        'Content-Type': 'application/json',
        ...(cwd ? { 'x-localix-cwd': cwd } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, ...(params ? { params } : {}) }),
    })
    return (await response.json()) as { result?: any; error?: { code: number } }
  }
}

/** A scope whose enabled apps declare `commands`, as the loader collects them. */
function commandScope(
  projectId: string,
  cwd: string,
  commands: LoadedMiniApps['commands'],
): LoadedScope {
  const loaded = emptyLoadedMiniApps()
  loaded.commands = commands
  return { projectId, cwd, loaded }
}

const adapt = {
  app: 'learning',
  name: 'adapt',
  description: 'Adapt a lesson to the learner.',
  prompt: 'Adapt the lesson ${arguments} to what the learner knows.',
}

describe('the mini apps’ commands as the MCP server’s prompts', () => {
  it('lists each enabled app’s command under its app’s name, with one optional argument', async () => {
    const call = mcpServer(() => [
      commandScope('', '/home', [adapt, { ...adapt, name: 'db:migrate', prompt: 'Migrate.' }]),
    ])
    const { result } = await call('prompts/list')
    expect(result.prompts).toEqual([
      {
        name: 'learning__adapt',
        description: 'Adapt a lesson to the learner.',
        arguments: [{ name: 'arguments', description: 'What to run it on', required: false }],
      },
      expect.objectContaining({ name: 'learning__db_migrate' }),
    ])
  })

  it('gets a command as one user message, its prompt filled with what was typed', async () => {
    const call = mcpServer(() => [commandScope('', '/home', [adapt])])
    const { result } = await call('prompts/get', {
      name: 'learning__adapt',
      arguments: { arguments: 'fractions' },
    })
    expect(result).toEqual({
      description: 'Adapt a lesson to the learner.',
      messages: [
        {
          role: 'user',
          content: { type: 'text', text: 'Adapt the lesson fractions to what the learner knows.' },
        },
      ],
    })
    const bare = await call('prompts/get', { name: 'learning__adapt' })
    expect(bare.result.messages[0].content.text).toBe(
      'Adapt the lesson  to what the learner knows.',
    )
  })

  it('answers a command no enabled app declares with invalid params', async () => {
    const call = mcpServer(() => [commandScope('', '/home', [adapt])])
    expect((await call('prompts/get', { name: 'learning__nope' })).error?.code).toBe(-32602)
  })

  it('drops a command once its app is disabled, and serves the project holding the folder', async () => {
    let scopes = [commandScope('', '/home', []), commandScope('p1', '/work/a', [adapt])]
    const call = mcpServer(() => scopes)
    const listed = async (cwd?: string) =>
      ((await call('prompts/list', undefined, cwd)).result.prompts as Array<{ name: string }>).map(
        (prompt) => prompt.name,
      )
    expect(await listed('/work/a/src')).toEqual(['learning__adapt'])
    expect(await listed()).toEqual([])
    // Disabling the app reloads the scope without it.
    scopes = [commandScope('', '/home', []), commandScope('p1', '/work/a', [])]
    expect(await listed('/work/a/src')).toEqual([])
    const gone = await call('prompts/get', { name: 'learning__adapt' }, '/work/a/src')
    expect(gone.error?.code).toBe(-32602)
  })
})
