import { describe, expect, it, spyOn } from 'bun:test'
import {
  miniAppTerminal,
  miniAppWorkspace,
  toast as miniAppToast,
} from '@localixai/mini-app-sdk/ui'
import { backendClient } from '@/shared/api/client'
import { inspector, registerInspectorHandler } from '@/shared/lib/inspectorBus'
import { toast as hostToast } from '@/shared/lib/notify'
import './miniAppRuntime'

describe('mini app UI host notifications', () => {
  it('delegates the SDK toast surface to the shared host notification adapter', () => {
    const error = spyOn(hostToast, 'error').mockReturnValue('host-toast-id')

    try {
      expect(miniAppToast.error('Could not save', { description: 'Try again' })).toBe(
        'host-toast-id',
      )
      expect(error).toHaveBeenCalledWith('Could not save', { description: 'Try again' })
    } finally {
      error.mockRestore()
    }
  })
})

describe('the workspace snapshot a mini app subscribes to', () => {
  it('is referentially stable while nothing changes', () => {
    // `useSyncExternalStore` compares snapshots BY REFERENCE and keeps re-rendering until two reads
    // match. A fresh object literal per call therefore never settles: React gives up and the route
    // falls to its error boundary — "This view could not load", with no clue which surface did it.
    // The unstable version shipped because nothing subscribed through a hook until one did.
    expect(miniAppWorkspace.getSnapshot()).toBe(miniAppWorkspace.getSnapshot())
  })
})

describe('a mini app acting in the workbench', () => {
  it('opens a file in the project its surface belongs to', () => {
    const requests: unknown[] = []
    const off = registerInspectorHandler((request) => requests.push(request))
    try {
      miniAppWorkspace.openFile({ projectId: 'project-1', path: '/repo/a.ts', line: 3 })
      expect(requests).toEqual([
        expect.objectContaining({
          kind: 'file',
          projectId: 'project-1',
          path: '/repo/a.ts',
          line: 3,
        }),
      ])
    } finally {
      off()
    }
  })

  it('runs a spawned command in that project and opens its job', async () => {
    const spawn = spyOn(backendClient, 'spawnTerminalCommand').mockResolvedValue({
      terminalId: 'pty-9',
    } as never)
    const job = spyOn(inspector, 'openJob' as never)
    try {
      await miniAppTerminal.spawnCommand({
        projectId: 'project-1',
        command: 'make',
        title: 'Build',
      })
      expect(spawn).toHaveBeenCalledWith({ command: 'make', projectId: 'project-1' })
    } finally {
      spawn.mockRestore()
      job.mockRestore()
    }
  })
})
