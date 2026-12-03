import { afterEach, describe, expect, it } from 'bun:test'
import { Hono } from 'hono'

import type { AppContext } from '../../app'
import { createLogger } from '../../lib/logger'
import { serveRealtime, workspaceFrame, type RealtimeServer } from '../../testing/realtime-socket'
import { createWorkspaceStream } from './workspace-stream'
import {
  createRealtimeRoute,
  type RealtimeChat,
  type RealtimeChatPage,
  type RealtimeDeps,
} from './ws'

/** A stand-in for Studio's localixd host: what each page sent, and the page objects it holds. */
function fakeChatHost() {
  const pages = new Map<string, RealtimeChatPage>()
  const attached: string[] = []
  const projects: (string | null)[] = []
  const received: { view: string; message: unknown }[] = []
  const closed: { view: string; returns: boolean }[] = []
  let onClosed: (() => void) | null = null
  const host: RealtimeChat = {
    attach(view, page, project) {
      attached.push(view)
      projects.push(project)
      pages.set(view, page)
    },
    page(view, message) {
      received.push({ view, message })
    },
    closed(view, returns) {
      closed.push({ view, returns })
      onClosed?.()
    },
  }
  /** Resolves once `closed` has been called `count` times in all. */
  const closedTimes = (count: number) =>
    new Promise<void>((resolve) => {
      const check = () => {
        if (closed.length >= count) resolve()
      }
      onClosed = check
      check()
    })
  return { host, pages, attached, projects, received, closed, closedTimes }
}

let server: RealtimeServer | null = null
afterEach(async () => {
  await server?.stop()
  server = null
})

/** `/rpc/ws` on its own, behind a boundary that names the user as the real one does. */
function serve(deps: Omit<RealtimeDeps, 'logger'>) {
  const app = new Hono<AppContext>()
  app.use('*', async (c, next) => {
    c.set('userId', c.req.header('x-user-id') ?? 'u1')
    await next()
  })
  app.get('/rpc/ws', createRealtimeRoute({ ...deps, logger: createLogger('error') }))
  server = serveRealtime(app.fetch)
  return server
}

describe('the workspace stream on the socket', () => {
  it("reaches only the sockets watching that project, and every socket of the user for the user's own frames", async () => {
    const workspace = createWorkspaceStream()
    const s = serve({ workspace })
    const watcher = await s.connect('u1')
    const other = await s.connect('u1')
    const stranger = await s.connect('u2')
    expect(await watcher.rpc({ t: 'workspace.watch', projectIds: ['p1'] })).toMatchObject({
      ok: true,
      result: { watching: 1 },
    })
    await other.rpc({ t: 'workspace.watch', projectIds: ['p2'] })
    await stranger.rpc({ t: 'workspace.watch', projectIds: ['p1'] })

    workspace.publish('u1', 'p1', { type: 'fs.changed', projectId: 'p1', paths: ['/w/src'] })
    workspace.publishToUser('u1', { type: 'resources.changed', resources: ['projects'] })

    const fs = await watcher.frame((f) => f.tag === 'w' && f.lines[0] === 'p1')
    expect(workspaceFrame(fs)).toEqual({
      project: 'p1',
      event: { type: 'fs.changed', projectId: 'p1', paths: ['/w/src'] },
    })
    const poke = await other.frame((f) => f.tag === 'w')
    expect(workspaceFrame(poke)).toEqual({
      project: '',
      event: { type: 'resources.changed', resources: ['projects'] },
    })
    await Promise.all([watcher.settle(), other.settle(), stranger.settle()])
    expect(watcher.frames.filter((f) => f.tag === 'w')).toHaveLength(2)
    // The project frame is not for a socket watching another project, nor for another user.
    expect(other.frames.filter((f) => f.tag === 'w')).toHaveLength(1)
    expect(stranger.frames).toEqual([])
  })

  it('stops a project’s frames once the socket unwatches it', async () => {
    const workspace = createWorkspaceStream()
    const s = serve({ workspace })
    const socket = await s.connect('u1')
    await socket.rpc({ t: 'workspace.watch', projectIds: ['p1', 'p2'] })
    expect(await socket.rpc({ t: 'workspace.unwatch', projectIds: ['p1'] })).toMatchObject({
      result: { watching: 1 },
    })
    workspace.publish('u1', 'p1', { type: 'lsp.status', projectId: 'p1', servers: [] })
    workspace.publish('u1', 'p2', { type: 'lsp.status', projectId: 'p2', servers: [] })
    await socket.frame((f) => f.lines[0] === 'p2')
    await socket.settle()
    expect(socket.frames.map((f) => f.lines[0])).toEqual(['p2'])
  })
})

describe('chat pages on the socket', () => {
  it('hands a chat.page message to the host, attaching the page once per view', async () => {
    const chat = fakeChatHost()
    const socket = await serve({ chat: chat.host }).connect('u1')
    const message = { intent: 'send', text: 'hello' }
    expect(await socket.rpc({ t: 'chat.page', view: 'v1', message })).toMatchObject({ ok: true })
    await socket.rpc({ t: 'chat.page', view: 'v1', message: { intent: 'stop' } })
    expect(chat.attached).toEqual(['v1'])
    expect(chat.received).toEqual([
      { view: 'v1', message },
      { view: 'v1', message: { intent: 'stop' } },
    ])
  })

  it('tells the host which project a page belongs to, so its chats start in that folder', async () => {
    const chat = fakeChatHost()
    const socket = await serve({ chat: chat.host }).connect('u1')
    await socket.rpc({ t: 'chat.page', view: 'v1', project: 'PRJ-2', message: {} })
    await socket.rpc({ t: 'chat.page', view: 'v2', message: {} })
    expect(chat.projects).toEqual(['PRJ-2', null])
  })

  it("sends the host's frames for a page to that page's socket only", async () => {
    const chat = fakeChatHost()
    const s = serve({ chat: chat.host })
    const mine = await s.connect('u1')
    const elsewhere = await s.connect('u1')
    await mine.rpc({ t: 'chat.page', view: 'v1', message: {} })
    await elsewhere.rpc({ t: 'chat.page', view: 'v2', message: {} })

    chat.pages.get('v1')?.post({ kind: 'transcript', items: 1 })
    chat.pages.get('v1')?.command({ kind: 'open-file', path: '/w/a.ts' })

    const posted = await mine.frame((f) => f.tag === 'c')
    expect(posted.lines[0]).toBe('v1')
    expect(JSON.parse(posted.lines.slice(1).join('\n'))).toEqual({ kind: 'transcript', items: 1 })
    const command = await mine.frame((f) => f.tag === 'x')
    expect(command.lines[0]).toBe('v1')
    expect(JSON.parse(command.lines.slice(1).join('\n'))).toEqual({
      kind: 'open-file',
      path: '/w/a.ts',
    })
    await elsewhere.settle()
    expect(elsewhere.frames).toEqual([])
  })

  it('tells the host a page closed: as asked by chat.closed, and as returning when the socket drops', async () => {
    const chat = fakeChatHost()
    const socket = await serve({ chat: chat.host }).connect('u1')
    await socket.rpc({ t: 'chat.page', view: 'v1', message: {} })
    await socket.rpc({ t: 'chat.page', view: 'v2', message: {} })
    await socket.rpc({ t: 'chat.closed', view: 'v1', returns: false })
    // A second close of the same view, or of a view never opened, is not news to the host.
    await socket.rpc({ t: 'chat.closed', view: 'v1', returns: false })
    await socket.rpc({ t: 'chat.closed', view: 'never', returns: false })
    expect(chat.closed).toEqual([{ view: 'v1', returns: false }])

    const dropped = chat.closedTimes(2)
    await socket.close()
    await dropped
    expect(chat.closed).toEqual([
      { view: 'v1', returns: false },
      { view: 'v2', returns: true },
    ])
  })

  it('answers a chat.page with chat_unavailable when no host is wired', async () => {
    const socket = await serve({}).connect('u1')
    expect(await socket.rpc({ t: 'chat.page', view: 'v1', message: {} })).toMatchObject({
      ok: false,
      code: 'chat_unavailable',
      status: 503,
    })
  })
})

describe('every request gets exactly one reply', () => {
  it('a malformed command is a 400 and an unknown one a 404, never silence', async () => {
    const socket = await serve({}).connect('u1')
    expect(await socket.rpc({ t: 'workspace.watch', projectIds: [] })).toMatchObject({
      ok: false,
      code: 'invalid_request',
      status: 400,
    })
    expect(await socket.rpc({ t: 'session.watch', sessionIds: ['s1'] })).toMatchObject({
      ok: false,
      code: 'unknown_command',
      status: 404,
    })
  })
})
