import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'

import type * as EventSocketModule from './eventSocket'

/**
 * NO `mock.module` here, deliberately.
 *
 * This file used to replace `@/shared/lib/desktop` wholesale with
 * `{ isDesktop: false, getDesktopApiPort: () => null }`. Bun's `mock.module` is
 * PROCESS-global and never unwound, so every later test file in the same run saw a
 * `desktop` module with those two exports and nothing else. It survived only on file
 * ordering, and adding one unrelated UI test was enough to tip it over:
 * `useRealtimeConnection.dom.test.tsx` failed with `undefined is not an object
 * (evaluating 'socket.open')` in the full suite while passing on its own, because a
 * forced `isDesktop: false` changed which origin `eventSocket` resolved and no socket
 * was ever constructed.
 *
 * The mock was also unnecessary: with no `__LOCALIX_DESKTOP` / `__TAURI_INTERNALS__`
 * on `window`, the real module already reports exactly that. All 16 tests here pass
 * without it.
 */

const NativeWebSocket = globalThis.WebSocket

let eventSocketModule: typeof EventSocketModule

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3

  readonly url: string
  readyState = FakeWebSocket.CONNECTING
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  send(text: string): void {
    this.sent.push(text)
  }

  open(): void {
    this.readyState = FakeWebSocket.OPEN
    this.onopen?.()
  }

  close(): void {
    // A real browser never dispatches `onclose` synchronously from `close()` — the
    // socket transitions to CLOSED and the close event is delivered on a LATER task.
    // Modelling that faithfully is what surfaces the stale-socket race: a `release()`
    // that closes the socket, followed immediately by a `retain()` that opens a new
    // one, leaves the old socket's `onclose` to fire only afterwards, by which point
    // the module already tracks the newer socket.
    if (this.readyState === FakeWebSocket.CLOSED) return
    this.readyState = FakeWebSocket.CLOSED
    queueMicrotask(() => this.onclose?.())
  }
}

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('eventSocket', () => {
  beforeEach(async () => {
    eventSocketModule = await import('./eventSocket')
    // Establish the singleton's state, do not inherit it. Resetting only in `afterEach`
    // protects the NEXT file; this one still met an already-open socket left by another
    // suite, so `connect()` took its `if (socket) return` path and no FakeWebSocket was
    // ever constructed (`FakeWebSocket.instances[0]` undefined).
    eventSocketModule.resetEventSocketForTests()
    FakeWebSocket.instances = []
  })

  afterEach(() => {
    eventSocketModule.resetEventSocketForTests()
    FakeWebSocket.instances = []
    globalThis.WebSocket = NativeWebSocket
  })

  it('does not flush queued RPC frames after their requests were rejected on close', async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket

    const unsubscribe = eventSocketModule.eventSocket.onWorkspaceEvent(() => {})
    const request = eventSocketModule.eventSocket.request({
      t: 'send',
      projectId: 'p1',
      prompt: 'hello',
    })
    expect(eventSocketModule.getEventSocketDebugStateForTests()).toEqual({
      refCount: 2,
      pendingRequests: 1,
      outbound: 1,
    })

    FakeWebSocket.instances[0].close()
    expect(request).rejects.toMatchObject({ code: 'ws_closed' })
    expect(eventSocketModule.getEventSocketDebugStateForTests()).toEqual({
      refCount: 1,
      pendingRequests: 0,
      outbound: 0,
    })

    expect(eventSocketModule.runScheduledReconnectForTests()).toBeTrue()
    expect(FakeWebSocket.instances).toHaveLength(2)
    FakeWebSocket.instances[1].open()
    expect(FakeWebSocket.instances[1].sent).toEqual([])

    unsubscribe()
  })

  it('observes RPC lifecycle with correlation and allowlisted metadata only', async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: EventSocketModule.RpcRequestEvent[] = []
    const off = eventSocketModule.eventSocket.onRequestEvent((event) => seen.push(event))
    const request = eventSocketModule.eventSocket.request({
      t: 'send',
      projectId: 'p1',
      prompt: 'must never enter event history',
    })
    const ws = FakeWebSocket.instances[0]
    ws.open()
    ws.onmessage?.({ data: 'r\n{"id":"q1","ok":true,"result":{"ok":true}}' })

    expect(await request).toEqual({ ok: true })
    expect(seen.map(({ phase }) => phase)).toEqual(['started', 'succeeded'])
    expect(seen[0]).toMatchObject({
      traceId: 'q1',
      operation: 'send',
      attributes: { projectId: 'p1' },
    })
    expect(seen[0]?.attributes).not.toHaveProperty('prompt')
    off()
  })

  it('hands a workspace frame to its handlers with the project it is addressed to', () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: Array<{ projectId: string | null; type: string }> = []
    const unsubscribe = eventSocketModule.eventSocket.onWorkspaceEvent((projectId, event) =>
      seen.push({ projectId, type: event.type }),
    )
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.onmessage?.({
      data: `w\nproject-1\n${JSON.stringify({ type: 'lsp.status', projectId: 'project-1', servers: [] })}`,
    })
    // A user-wide event carries no project address.
    ws.onmessage?.({ data: `w\n\n${JSON.stringify({ type: 'resources.changed', resources: [] })}` })

    expect(seen).toEqual([
      { projectId: 'project-1', type: 'lsp.status' },
      { projectId: null, type: 'resources.changed' },
    ])
    unsubscribe()
  })

  it('reports a malformed workspace frame instead of dropping it silently', () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: string[] = []
    const diagnostics: EventSocketModule.RealtimeDiagnosticEvent[] = []
    const offDiagnostic = eventSocketModule.eventSocket.onDiagnosticEvent((event) =>
      diagnostics.push(event),
    )
    const unsubscribe = eventSocketModule.eventSocket.onWorkspaceEvent((_projectId, event) =>
      seen.push(event.type),
    )
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.onmessage?.({ data: 'w\nproject-1\n{not json' })

    expect(seen).toEqual([])
    expect(diagnostics).toMatchObject([{ kind: 'frame.envelope.invalid', severity: 'error' }])
    unsubscribe()
    offDiagnostic()
  })

  it('isolates a throwing workspace handler so the others still get the event', () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: string[] = []
    const error = mock(() => {})
    const previousError = console.error
    console.error = error
    const offBad = eventSocketModule.eventSocket.onWorkspaceEvent(() => {
      throw new Error('broken feature handler')
    })
    const offGood = eventSocketModule.eventSocket.onWorkspaceEvent((_projectId, event) =>
      seen.push(event.type),
    )
    try {
      const ws = FakeWebSocket.instances[0]
      ws.open()
      ws.onmessage?.({
        data: `w\n\n${JSON.stringify({ type: 'resources.changed', resources: [] })}`,
      })
      expect(seen).toEqual(['resources.changed'])
      expect(error).toHaveBeenCalledTimes(1)
    } finally {
      console.error = previousError
      offBad()
      offGood()
    }
  })

  // React StrictMode probes every effect with setup → cleanup → setup in one
  // synchronous turn. The committed owner should inherit the connecting socket,
  // not close it and create another connection that warns in the browser console.
  it('a same-turn re-subscribe reuses the connecting socket', async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket

    // mount → unmount → mount within one tick (StrictMode / HMR).
    const unsub1 = eventSocketModule.eventSocket.onWorkspaceEvent(() => {})
    expect(FakeWebSocket.instances).toHaveLength(1)

    unsub1() // release(): arms an end-of-turn disconnect
    const unsub2 = eventSocketModule.eventSocket.onWorkspaceEvent(() => {}) // retain(): cancels it
    await flushMicrotasks()
    expect(FakeWebSocket.instances).toHaveLength(1)
    const reused = FakeWebSocket.instances[0]
    const nonClosed = FakeWebSocket.instances.filter((s) => s.readyState !== FakeWebSocket.CLOSED)
    expect(nonClosed).toEqual([reused])

    reused.open()
    expect(eventSocketModule.getEventSocketDebugStateForTests().refCount).toBe(1)

    unsub2()
    await flushMicrotasks()
    expect(reused.readyState).toBe(FakeWebSocket.CLOSED)
  })

  it('cancels server work when a request times out locally', () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const request = eventSocketModule.eventSocket.request(
      { t: 'predictNextEdit' },
      { timeoutMs: 50 },
    )
    const ws = FakeWebSocket.instances[0]
    ws.open()
    expect(request).rejects.toMatchObject({ code: 'ws_timeout' })
    expect(ws.sent.map((frame) => JSON.parse(frame))).toEqual([
      { t: 'predictNextEdit', id: 'q1' },
      { id: 'cancel:q1', t: 'cancel', requestId: 'q1' },
    ])
  })

  it('tells subscribers the socket went DOWN at the moment it drops', async () => {
    // The gap this closes: `onReconnect` fires on the way BACK UP, so a liveness flag
    // fed only by it means "last heard live" and stays true for the whole outage —
    // precisely when a fallback poll is the only feed left.
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: string[] = []
    const offDown = eventSocketModule.eventSocket.onDisconnect(() => seen.push('down'))
    const offUp = eventSocketModule.eventSocket.onReconnect(() => seen.push('up'))
    const unsubscribe = eventSocketModule.eventSocket.onWorkspaceEvent(() => {})

    FakeWebSocket.instances[0].open()
    await flushMicrotasks()
    // Nothing yet: an open socket is neither down nor reconnected.
    expect(seen).toEqual([])

    FakeWebSocket.instances[0].close()
    await flushMicrotasks()
    // DOWN must arrive here — while the socket is gone — not later.
    expect(seen).toEqual(['down'])

    offDown()
    offUp()
    unsubscribe()
  })

  it('isolates disconnect handlers so one failure cannot block reconnect', async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: string[] = []
    const error = mock(() => {})
    const previousError = console.error
    console.error = error
    const offBad = eventSocketModule.eventSocket.onDisconnect(() => {
      throw new Error('broken feature disconnect')
    })
    const offGood = eventSocketModule.eventSocket.onDisconnect(() => seen.push('down'))
    const unsubscribe = eventSocketModule.eventSocket.onWorkspaceEvent(() => {})
    try {
      FakeWebSocket.instances[0].open()
      FakeWebSocket.instances[0].close()
      await flushMicrotasks()
      expect(seen).toEqual(['down'])
      expect(error).toHaveBeenCalledTimes(1)

      expect(eventSocketModule.runScheduledReconnectForTests()).toBeTrue()
      expect(FakeWebSocket.instances).toHaveLength(2)
    } finally {
      console.error = previousError
      offBad()
      offGood()
      unsubscribe()
    }
  })

  it('still fires reconnect on the way back up, and only then', async () => {
    // The reverse direction: the new hook must not displace or pre-empt `onReconnect`.
    // If this goes red, every subscriber that reconciles on reconnect stopped doing so.
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: string[] = []
    const offDown = eventSocketModule.eventSocket.onDisconnect(() => seen.push('down'))
    const offUp = eventSocketModule.eventSocket.onReconnect(() => seen.push('up'))
    const unsubscribe = eventSocketModule.eventSocket.onWorkspaceEvent(() => {})

    FakeWebSocket.instances[0].open()
    await flushMicrotasks()
    FakeWebSocket.instances[0].close()
    await flushMicrotasks()
    expect(seen).toEqual(['down'])

    // Execute the scheduled reconnect and drive the replacement socket open.
    expect(eventSocketModule.runScheduledReconnectForTests()).toBeTrue()
    FakeWebSocket.instances[1].open()
    await flushMicrotasks()
    expect(seen).toEqual(['down', 'up'])

    offDown()
    offUp()
    unsubscribe()
  })

  it('isolates reconnect handlers so one failure cannot strand queued RPCs', async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket
    const seen: string[] = []
    const error = mock(() => {})
    const previousError = console.error
    console.error = error
    const offBad = eventSocketModule.eventSocket.onReconnect(() => {
      throw new Error('broken feature reconcile')
    })
    const offGood = eventSocketModule.eventSocket.onReconnect(() => seen.push('good'))
    const unsubscribe = eventSocketModule.eventSocket.onWorkspaceEvent(() => {})
    try {
      FakeWebSocket.instances[0].open()
      FakeWebSocket.instances[0].close()
      await flushMicrotasks()
      expect(eventSocketModule.runScheduledReconnectForTests()).toBeTrue()
      const replacement = FakeWebSocket.instances[1]
      const pending = eventSocketModule.eventSocket.request({ t: 'run_terminal' })
      replacement.open()
      expect(seen).toEqual(['good'])
      expect(error).toHaveBeenCalledTimes(1)
      expect(replacement.sent).toHaveLength(1)
      void pending.catch(() => {})
    } finally {
      console.error = previousError
      offBad()
      offGood()
      unsubscribe()
    }
  })
})
