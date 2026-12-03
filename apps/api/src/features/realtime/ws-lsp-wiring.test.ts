/// <reference types="bun" />

import { afterEach, describe, expect, it } from 'bun:test'

import { createApp, type AppDeps } from '../../app'
import { createLogger } from '../../lib/logger'
import { serveRealtime, type RealtimeServer } from '../../testing/realtime-socket'
import type { RealtimeChat } from './ws'
import type { RealtimeLspService } from './ws-lsp'

/**
 * The composition root, end-to-end, over a REAL websocket.
 *
 * The unit under test is `app.ts`'s realtime wiring — NOT `ws-lsp.ts`. A hand-written adapter
 * the composition root once passed re-typed the LSP service's signature one parameter short, and
 * TypeScript accepts a 4-param function where a 5-param one is expected, so only a test that
 * drives the socket through the real `createApp` can observe a dropped argument.
 */

interface CodeActionCall {
  userId: string
  projectId: string
  file: string
  range: unknown
  kinds: string[] | undefined
}

/** A spy standing in for the LSP document service, recording what the wiring forwards. */
function createLspSpy() {
  const codeActionCalls: CodeActionCall[] = []
  const service = {
    codeAction: async (
      userId: string,
      projectId: string,
      file: string,
      range: unknown,
      kinds?: string[],
    ) => {
      codeActionCalls.push({ userId, projectId, file, range, kinds })
      return []
    },
  }
  return { service: service as unknown as RealtimeLspService, codeActionCalls }
}

let server: RealtimeServer | null = null
afterEach(async () => {
  await server?.stop()
  server = null
})

/** The real app over a real Bun socket; the rest of its dependencies are never reached. */
function serveApp(realtime: AppDeps['realtime']) {
  const app = createApp({
    logger: createLogger('error'),
    defaultUserId: 'local-user',
    realtime,
  } as unknown as AppDeps)
  server = serveRealtime(app.fetch)
  return server
}

const RANGE = { start: { line: 0, character: 0 }, end: { line: 4, character: 0 } }

describe('app.ts realtime LSP wiring', () => {
  it('forwards the project and `kinds` of an lsp.codeAction command to the service', async () => {
    const { service, codeActionCalls } = createLspSpy()
    const socket = await serveApp({ lsp: service }).connect()

    const reply = await socket.rpc({
      t: 'lsp.codeAction',
      projectId: 'p1',
      file: '/repo/a.ts',
      range: RANGE,
      kinds: ['source.organizeImports'],
    })

    expect(reply.ok).toBe(true)
    // The defect: a 4-param adapter dropped `kinds`, so the service fell back to its
    // `['quickfix']` default and "Organize imports" silently returned quick-fixes.
    expect(codeActionCalls).toEqual([
      {
        userId: 'local-user',
        projectId: 'p1',
        file: '/repo/a.ts',
        range: RANGE,
        kinds: ['source.organizeImports'],
      },
    ])
  })

  it('still forwards an omitted `kinds` as undefined (service default applies)', async () => {
    const { service, codeActionCalls } = createLspSpy()
    const socket = await serveApp({ lsp: service }).connect()

    await socket.rpc({ t: 'lsp.codeAction', projectId: 'p1', file: '/repo/a.ts', range: RANGE })

    expect(codeActionCalls).toHaveLength(1)
    expect(codeActionCalls[0]?.kinds).toBeUndefined()
  })
})

describe('app.ts realtime chat wiring', () => {
  it("hands a chat page's message to the host it was given", async () => {
    const received: unknown[] = []
    const chat: RealtimeChat = {
      attach: () => {},
      page: (view, message) => void received.push({ view, message }),
      closed: () => {},
    }
    const socket = await serveApp({ chat }).connect()

    expect(
      await socket.rpc({ t: 'chat.page', view: 'v1', message: { intent: 'send' } }),
    ).toMatchObject({ ok: true })
    expect(received).toEqual([{ view: 'v1', message: { intent: 'send' } }])
  })
})
