import { describe, expect, test } from 'bun:test'
import type { WorkspaceEvent } from '@localixai/api/client'

import { startResourceSyncTransport } from './resourceSyncTransport'

function harness(connected = false) {
  const handlers: { open?: () => void; down?: () => void } = {}
  let onEvent: (projectId: string | null, event: WorkspaceEvent) => void = () => {}
  const socket = {
    onConnected: (handler: () => void) => ((handlers.open = handler), () => {}),
    onDisconnect: (handler: () => void) => ((handlers.down = handler), () => {}),
    onWorkspaceEvent: (handler: typeof onEvent) => ((onEvent = handler), () => {}),
    isConnected: () => connected,
  }
  const calls: unknown[][] = []
  const sync = {
    connected: () => calls.push(['connected']),
    disconnected: () => calls.push(['disconnected']),
    invalidate: (resources: readonly string[]) => calls.push(['invalidate', resources]),
  }
  const stop = startResourceSyncTransport(socket as never, sync as never)
  return { handlers, emit: (event: WorkspaceEvent) => onEvent(null, event), calls, stop }
}

describe('resource sync over the socket', () => {
  test('every open re-reads everything, since the server replays nothing', () => {
    const { handlers, calls } = harness()
    handlers.open?.()
    handlers.down?.()
    handlers.open?.()
    expect(calls).toEqual([['connected'], ['disconnected'], ['connected']])
  })

  test('a socket already open when the transport starts counts as an open', () => {
    expect(harness(true).calls).toEqual([['connected']])
  })

  test('a resources poke re-reads what it names; other workspace events do not', () => {
    const { emit, calls } = harness()
    emit({ type: 'resources.changed', resources: ['projects', 'store'] })
    emit({ type: 'fs.changed', projectId: 'p1', paths: [] })
    expect(calls).toEqual([['invalidate', ['projects', 'store']]])
  })

  test('stopping it leaves the scheduler disconnected', () => {
    const { calls, stop } = harness()
    stop()
    expect(calls).toEqual([['disconnected']])
  })
})
