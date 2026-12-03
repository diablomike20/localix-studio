import { afterEach, describe, expect, test } from 'bun:test'

import {
  bindMiniAppUiRuntime,
  miniAppExternal,
  miniAppFiles,
  miniAppRealtime,
  miniAppSecrets,
  miniAppTerminal,
  miniAppWorkspace,
  type MiniAppUiRuntime,
} from './runtime'

let unbind: (() => void) | undefined
afterEach(() => {
  unbind?.()
  unbind = undefined
})

function bind(overrides: Partial<MiniAppUiRuntime> = {}) {
  const runtime: MiniAppUiRuntime = {
    workspace: {
      openWorkItem: () => undefined,
      openFile: () => undefined,
      openDiff: () => undefined,
      closeWorkItems: () => undefined,
      focusWorkItem: () => undefined,
      openSidebarSection: () => undefined,
      getSnapshot: () => ({ items: {}, focusedId: null }),
      subscribe: () => () => undefined,
    },
    terminal: {
      openPanel: () => undefined,
      paste: () => undefined,
      openJob: () => undefined,
      spawnCommand: async () => ({ terminalId: 'terminal' }),
    },
    files: {
      announceReloaded: () => undefined,
      saveBlob: () => undefined,
      download: async () => undefined,
      pickFiles: async () => [],
      droppedPaths: async () => null,
      read: async (_projectId, path) => ({
        path,
        content: '',
        bytes: 0,
        truncated: false,
      }),
      watchWorkspace: () => () => undefined,
    },
    secrets: { listReferences: async () => [], set: async () => undefined },
    realtime: {
      onFrame: () => () => undefined,
      onReconnect: () => () => undefined,
      onDisconnect: () => () => undefined,
      request: async () => undefined,
    },
    projects: {
      resolvePath: async () => ({ id: 'project' }),
      refresh: async () => undefined,
    },
    clipboard: { writeText: async () => true },
    external: { open: () => undefined },
    ...overrides,
  }
  unbind = bindMiniAppUiRuntime(runtime)
  return runtime
}

describe('mini app UI runtime capabilities', () => {
  test('hands back the real paths of dropped files without opening or uploading them', async () => {
    const file = new File(['hello'], 'notes.md', { type: 'text/markdown' })
    bind({
      files: {
        announceReloaded: () => undefined,
        saveBlob: () => undefined,
        download: async () => undefined,
        pickFiles: async () => [],
        droppedPaths: async (files) =>
          files[0] === file ? [{ path: '/workspace/notes.md', isDir: false }] : null,
        read: async (_projectId, path) => ({
          path,
          content: '',
          bytes: 0,
          truncated: false,
        }),
        watchWorkspace: () => () => undefined,
      },
    })

    expect(await miniAppFiles.droppedPaths([file])).toEqual([
      { path: '/workspace/notes.md', isDir: false },
    ])
  })

  test('delegates agnostic workbench actions, each naming the project it acts for', () => {
    const opened: Array<[string, string | null]> = []
    const terminals: Array<[string, string]> = []
    bind({
      workspace: {
        openWorkItem: (request) => opened.push([request.id, request.scope]),
        openFile: () => undefined,
        openDiff: () => undefined,
        closeWorkItems: () => undefined,
        focusWorkItem: () => undefined,
        openSidebarSection: () => undefined,
        getSnapshot: () => ({ items: {}, focusedId: null }),
        subscribe: () => () => undefined,
      },
      terminal: {
        openPanel: () => undefined,
        paste: () => undefined,
        openJob: (request) => terminals.push([request.terminalId, request.projectId]),
        spawnCommand: async () => ({ terminalId: 'spawned-terminal' }),
      },
    })

    miniAppWorkspace.openWorkItem({
      workKind: 'example',
      id: 'item-1',
      title: 'Example',
      scope: 'project-1',
    })
    miniAppTerminal.openJob({ terminalId: 'terminal-1', projectId: 'project-1' })

    expect(opened).toEqual([['item-1', 'project-1']])
    expect(terminals).toEqual([['terminal-1', 'project-1']])
    // There is no "active project" to read: a mini app acts for the project it belongs to.
    expect('activeScope' in miniAppWorkspace.getSnapshot()).toBe(false)
  })

  test('rejects downloads outside mini app RPC routes', () => {
    bind()
    expect(() => miniAppFiles.download('https://example.com/file', 'file.txt')).toThrow()
    expect(() => miniAppFiles.download('/internal/file', 'file.txt')).toThrow()
  })

  test('delegates validated external URLs to the host', async () => {
    const opened: string[] = []
    bind({
      external: {
        open: (url) => {
          opened.push(url)
        },
      },
    })
    await miniAppExternal.open('https://example.com/book?q=reader')
    await miniAppExternal.open('tel:+35799123456')
    expect(opened).toEqual(['https://example.com/book?q=reader', 'tel:+35799123456'])
    expect(() => miniAppExternal.open('javascript:alert(1)')).toThrow()
    expect(() => miniAppExternal.open('tel:')).toThrow()
  })

  test('delegates host services without exposing their clients', async () => {
    const commands: string[] = []
    const written: string[] = []
    bind({
      terminal: {
        openPanel: () => undefined,
        paste: () => undefined,
        openJob: () => undefined,
        spawnCommand: async (request) => {
          commands.push(request.command)
          return { terminalId: 'terminal-2' }
        },
      },
      secrets: {
        listReferences: async () => [
          { key: 'TOKEN', label: 'Token', reference: '${secret:TOKEN}' },
        ],
        set: async ({ key }) => {
          written.push(key)
        },
      },
    })

    expect(
      await miniAppTerminal.spawnCommand({
        command: 'echo ok',
        projectId: 'project-1',
      }),
    ).toEqual({
      terminalId: 'terminal-2',
    })
    expect(await miniAppSecrets.listReferences()).toHaveLength(1)
    await miniAppSecrets.set({ key: 'TOKEN', value: 'opaque' })
    expect(commands).toEqual(['echo ok'])
    expect(written).toEqual(['TOKEN'])
  })

  test('reserves core realtime tags while delegating mini app frames', () => {
    const tags: string[] = []
    bind({
      realtime: {
        onFrame: (tag) => {
          tags.push(tag)
          return () => undefined
        },
        onReconnect: () => () => undefined,
        onDisconnect: () => () => undefined,
        request: async () => undefined,
      },
    })

    miniAppRealtime.onFrame('m', () => undefined)()
    expect(tags).toEqual(['m'])
    expect(() => miniAppRealtime.onFrame('w', () => undefined)).toThrow()
    // `n` is the notification journal; the browser guard used to forget it.
    expect(() => miniAppRealtime.onFrame('n', () => undefined)).toThrow()
    expect(() => miniAppRealtime.onFrame('wide', () => undefined)).toThrow()
  })

  test('ending a binding restores the one it shadowed instead of leaving nothing bound', () => {
    const focused: string[] = []
    const host = bind({
      workspace: {
        ...({} as MiniAppUiRuntime['workspace']),
        focusWorkItem: (id) => void focused.push(`host:${id}`),
      },
    })
    const unbindDouble = bindMiniAppUiRuntime({
      ...host,
      workspace: { ...host.workspace, focusWorkItem: (id) => void focused.push(`double:${id}`) },
    })
    miniAppWorkspace.focusWorkItem('a')
    unbindDouble()
    miniAppWorkspace.focusWorkItem('b')
    expect(focused).toEqual(['double:a', 'host:b'])
  })
})
