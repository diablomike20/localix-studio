import { describe, expect, spyOn, test } from 'bun:test'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'

import { createLspManager } from './lsp-manager'
import type { LspClientInfo } from './lsp-protocol'
import type { LspServerDef } from './lsp-servers'
import type { createLspClient } from './lsp-client'

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function fakeClient(onReady: () => void) {
  let open = false
  let disposed = 0
  const client = {
    serverId: 'fake',
    rootUri: 'file:///workspace',
    syncDocument: async () => {
      open = true
    },
    closeDocument: async () => {
      open = false
    },
    hasOpenDocuments: () => open,
    workspaceSymbols: async () => [],
    diagnostics: () => ({}),
    dispose: () => {
      disposed += 1
    },
  } as unknown as LspClientInfo
  onReady()
  return { client, disposed: () => disposed }
}

function fakeServer(spawn: LspServerDef['spawn']): LspServerDef {
  return {
    id: 'fake',
    extensions: ['.fake'],
    resolveRoot: (_file, root) => root,
    spawn,
  }
}

describe('LSP manager lifecycle', () => {
  test('evicts an idle server only after its last editor document closes', async () => {
    let state: ReturnType<typeof fakeClient> | undefined
    const manager = createLspManager({
      idleTimeoutMs: 5,
      createClient: (async (input) => {
        state = fakeClient(input.onReady ?? (() => {}))
        return state.client
      }) as typeof createLspClient,

      servers: [
        fakeServer(async () => ({
          process: { kill: () => true } as unknown as ChildProcessWithoutNullStreams,
          initialization: {},
        })),
      ],
    })

    await manager.openDocument('/workspace', '/workspace/a.fake', 'open')
    await pause(15)
    expect(state?.disposed()).toBe(0)

    await manager.closeDocument('/workspace', '/workspace/a.fake')
    await pause(15)
    expect(state?.disposed()).toBe(1)
    expect(manager.getServerStates('/workspace')).toEqual([])
    manager.dispose()
  })

  test('closes a document across independent language servers in parallel', async () => {
    let closeCalls = 0
    let releaseClose!: () => void
    const closeGate = new Promise<void>((resolve) => {
      releaseClose = resolve
    })
    const server = (id: string, extension: string): LspServerDef => ({
      id,
      extensions: [extension],
      resolveRoot: (_file, root) => root,
      spawn: async () => ({
        process: { kill: () => true } as unknown as ChildProcessWithoutNullStreams,
        initialization: {},
      }),
    })
    const manager = createLspManager({
      createClient: (async (input) => {
        input.onReady?.()
        return {
          serverId: input.serverId,
          rootUri: 'file:///workspace',
          syncDocument: async () => {},
          closeDocument: async () => {
            closeCalls += 1
            await closeGate
          },
          hasOpenDocuments: () => false,
          workspaceSymbols: async () => [],
          diagnostics: () => ({}),
          dispose: () => {},
        } as unknown as LspClientInfo
      }) as typeof createLspClient,
      servers: [server('one', '.one'), server('two', '.two')],
    })
    await Promise.all([
      manager.openDocument('/workspace', '/workspace/a.one', 'one'),
      manager.openDocument('/workspace', '/workspace/b.two', 'two'),
    ])

    const closing = manager.closeDocument('/workspace', '/workspace/a.one')
    await Promise.resolve()
    expect(closeCalls).toBe(2)
    releaseClose()
    await closing
    manager.dispose()
  })

  test('kills a server whose spawn resolves after manager disposal', async () => {
    let resolveSpawn!: (value: Awaited<ReturnType<LspServerDef['spawn']>>) => void
    const spawnGate = new Promise<Awaited<ReturnType<LspServerDef['spawn']>>>((resolve) => {
      resolveSpawn = resolve
    })
    const kill = spyOn(process, 'kill').mockImplementation(() => true as never)
    let createCalls = 0
    const manager = createLspManager({
      idleTimeoutMs: 5,
      createClient: (async () => {
        createCalls += 1
        return undefined
      }) as unknown as typeof createLspClient,

      servers: [fakeServer(() => spawnGate)],
    })

    const opening = manager.openDocument('/workspace', '/workspace/a.fake', 'open')
    await Promise.resolve()
    manager.dispose()
    try {
      resolveSpawn({
        process: { pid: 2 ** 30 } as unknown as ChildProcessWithoutNullStreams,
        initialization: {},
      })
      await opening

      if (process.platform !== 'win32') expect(kill).toHaveBeenCalledWith(-(2 ** 30), 'SIGTERM')
      expect(createCalls).toBe(0)
      expect(manager.getServerStates('/workspace')).toEqual([])
    } finally {
      kill.mockRestore()
    }
  })

  test('kills an initializing process immediately and disposes a late client', async () => {
    let resolveClient!: (client: LspClientInfo) => void
    const clientGate = new Promise<LspClientInfo>((resolve) => {
      resolveClient = resolve
    })
    let clientDisposed = 0
    const lateClient = {
      dispose: () => {
        clientDisposed += 1
      },
      hasOpenDocuments: () => false,
    } as unknown as LspClientInfo
    const kill = spyOn(process, 'kill').mockImplementation(() => true as never)
    const manager = createLspManager({
      createClient: (() => clientGate) as typeof createLspClient,

      servers: [
        fakeServer(async () => ({
          process: { pid: 2 ** 29 } as unknown as ChildProcessWithoutNullStreams,
          initialization: {},
        })),
      ],
    })

    const opening = manager.openDocument('/workspace', '/workspace/a.fake', 'open')
    await pause(0)
    manager.dispose()
    try {
      if (process.platform !== 'win32') expect(kill).toHaveBeenCalledWith(-(2 ** 29), 'SIGTERM')
      resolveClient(lateClient)
      await opening
      expect(clientDisposed).toBe(1)
    } finally {
      kill.mockRestore()
    }
  })
})
