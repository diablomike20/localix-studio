import { upgradeWebSocket, websocket } from 'hono/bun'

import type { Context } from 'hono'
import type { AppContext } from '../../app'
import { isApiError } from '../../lib/errors'
import type { Logger } from '../../lib/logger'
import type { InboxChange } from '../notifications/contracts'
import { parseRealtimeCommand } from './ws-commands'
import {
  createWsFrameConnection,
  type WsFrameConnection,
  type WsFrameRegistry,
} from '../ext/ws-frame-registry'
import { createLspChannel, type RealtimeLspService } from './ws-lsp'
import type { WorkspaceStream } from './workspace-stream'

// ONE WebSocket per window carries every live server→client frame (the workspace's terminals,
// language servers and watched files, the notification journal, the chat pages, mini app streams)
// and the client's commands. A browser allows only 6 concurrent HTTP/1.1 connections per origin
// shared across tabs; WebSockets are tracked under a separate, far larger budget. Bun sends
// protocol pings itself, so no app-level keepalive is needed.
export { websocket }

/** A chat page as the socket reaches it: the core's messages and Studio's commands, as JSON. */
export interface RealtimeChatPage {
  post(message: unknown): void
  command(command: unknown): void
}

/** Studio's localixd host, as the socket uses it (`features/localixd/host.ts`). */
export interface RealtimeChat {
  /** `project`: the project whose window draws the page, or null. */
  attach(view: string, page: RealtimeChatPage, project: string | null): void
  page(view: string, message: unknown): void
  closed(view: string, returns: boolean): void
}

// Dependencies may be absent so the route can be registered by a test harness with a partial set.
export interface RealtimeDeps {
  workspace?: WorkspaceStream
  /**
   * The user's notification journal, live. No replay ring: the journal is durable, so a client
   * subscribes first and then reads `GET /rpc/notifications?since=<cursor>`.
   */
  notificationsSubscribe?: (userId: string, listener: (change: InboxChange) => void) => () => void
  chat?: RealtimeChat
  lsp?: RealtimeLspService
  /** Live streams mini app subsystems contribute: a subscribe/unsubscribe pair and tagged frames. */
  wsFrames?: WsFrameRegistry
  logger: Logger
}

// Wire frames are newline-delimited text; JSON never holds a raw newline, so a client splits on
// the leading ones:
//   workspace frame: "w\n<projectId, or empty for the user's own>\n<event-json>"
//   notification:    "n\n<inbox-change-json>"
//   chat page:       "c\n<view>\n<host-message-json>" and "x\n<view>\n<studio-command-json>"
//   reply:           "r\n{id, ok, result|error}"

/** The most projects one socket may watch: a bound on a buggy client, not real usage. */
export const REALTIME_MAX_WATCHED_PROJECTS = 64

/** The chat pages one socket may carry. */
const MAX_CHAT_VIEWS = 64

export function createRealtimeRoute(deps: RealtimeDeps) {
  return upgradeWebSocket((c: Context<AppContext>) => {
    const userId = c.get('userId')
    const watching = new Set<string>()
    const views = new Set<string>()
    const unsubscribe: (() => void)[] = []
    const lspChannel = createLspChannel({ lsp: deps.lsp, userId, logger: deps.logger })
    let frameConn: WsFrameConnection | null = null
    let send: (frame: string) => void = () => undefined
    const chatPage = (view: string): RealtimeChatPage => ({
      post: (message) => send(`c\n${view}\n${JSON.stringify(message)}`),
      command: (command) => send(`x\n${view}\n${JSON.stringify(command)}`),
    })

    return {
      onOpen(_evt, ws) {
        send = (frame) => {
          try {
            ws.send(frame)
          } catch {
            /* socket closing — onClose tears the subscriptions down */
          }
        }
        if (deps.wsFrames) frameConn = createWsFrameConnection(deps.wsFrames, send, { userId })
        if (deps.workspace) {
          unsubscribe.push(
            deps.workspace.subscribe(userId, (project, data) => {
              if (project === null || watching.has(project)) send(`w\n${project ?? ''}\n${data}`)
            }),
          )
        }
        const notifications = deps.notificationsSubscribe?.(userId, (change) =>
          send(`n\n${JSON.stringify(change)}`),
        )
        if (notifications) unsubscribe.push(notifications)
      },
      onMessage(evt, ws) {
        const raw = evt.data
        if (typeof raw !== 'string') return
        let msg: unknown
        try {
          msg = JSON.parse(raw)
        } catch {
          return
        }
        if (!msg || typeof msg !== 'object' || !('id' in msg) || typeof msg.id !== 'string') return
        const id = msg.id
        const reply = (body: Record<string, unknown>) => {
          try {
            ws.send(`r\n${JSON.stringify({ id, ...body })}`)
          } catch {
            /* socket closing */
          }
        }
        const fail = (error: unknown) => {
          if (isApiError(error))
            reply({ ok: false, error: error.message, code: error.code, status: error.status })
          else
            reply({
              ok: false,
              error: error instanceof Error ? error.message : 'Request failed',
              status: 500,
            })
        }

        const command = parseRealtimeCommand(msg)
        if (command.kind === 'invalid') {
          reply({ ok: false, error: 'Invalid request', code: 'invalid_request', status: 400 })
          return
        }
        if (command.kind === 'workspace.watch' || command.kind === 'workspace.unwatch') {
          for (const project of command.projectIds) {
            if (command.kind === 'workspace.unwatch') watching.delete(project)
            else if (watching.size < REALTIME_MAX_WATCHED_PROJECTS) watching.add(project)
          }
          reply({ ok: true, result: { watching: watching.size } })
          return
        }
        if (command.kind === 'chat.page') {
          const chat = deps.chat
          if (!chat) {
            reply({ ok: false, error: 'Chat unavailable', code: 'chat_unavailable', status: 503 })
            return
          }
          if (!views.has(command.view)) {
            if (views.size >= MAX_CHAT_VIEWS) {
              reply({ ok: false, error: 'Too many chats', code: 'too_many_views', status: 429 })
              return
            }
            views.add(command.view)
            chat.attach(command.view, chatPage(command.view), command.project)
          }
          chat.page(command.view, command.message)
          reply({ ok: true, result: null })
          return
        }
        if (command.kind === 'chat.closed') {
          if (views.delete(command.view)) deps.chat?.closed(command.view, command.returns)
          reply({ ok: true, result: null })
          return
        }
        if (lspChannel.handle(command, reply, fail)) return
        // A command not known here may be a mini app subsystem's live stream.
        if (command.kind === 'unknown' && command.t && frameConn) {
          if (frameConn.subscribe(command.t, command.data)) {
            reply({ ok: true, result: { subscribed: true } })
            return
          }
          if (frameConn.unsubscribe(command.t, command.data)) {
            reply({ ok: true, result: { unsubscribed: true } })
            return
          }
        }
        deps.logger.warn({ event: 'ws.unknown_command', userId, t: command.kind })
        // Every envelope with a request id gets exactly one reply, so version skew shows as an
        // error rather than a request that never settles.
        reply({ ok: false, error: 'Unknown command', code: 'unknown_command', status: 404 })
      },
      onClose() {
        for (const stop of unsubscribe.splice(0)) stop()
        // A page whose socket dropped comes back with the same view when the window reconnects.
        for (const view of views) deps.chat?.closed(view, true)
        views.clear()
        frameConn?.teardown()
        frameConn = null
        lspChannel.teardown()
        send = () => undefined
      },
      onError(evt) {
        const cause = (evt as { error?: unknown }).error
        deps.logger.warn({
          event: 'ws.error',
          userId,
          detail: cause instanceof Error ? cause.message : evt.type,
        })
      },
    }
  })
}
