/**
 * Which chat a mini app's wake lands in, for a project's folder. The chat a page shows there comes
 * first, since the person is looking at it; then any chat open in that folder. A wake never opens a
 * chat of its own, and never lands in another project's chat.
 */
import type { Route, SessionId, SessionView, ViewId } from '@localix-ai/code-contracts'

export interface WakeView {
  readonly open: Readonly<Record<SessionId, Pick<SessionView, 'id' | 'cwd'>>>
  readonly routes: Readonly<Record<ViewId, Route>>
}

export function wakeTarget(state: WakeView, folder: string): SessionId | null {
  const inFolder = (session: SessionId): boolean => state.open[session]?.cwd === folder
  for (const route of Object.values(state.routes))
    if (route.kind === 'session' && inFolder(route.session)) return route.session
  const open = Object.values(state.open).find((session) => session.cwd === folder)
  return open?.id ?? null
}
