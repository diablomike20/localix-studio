import { useCallback, useState } from 'react'
import type { z } from 'zod'

import { useStoreSnapshot } from './store-snapshot'
import { useWorkItemProjectId } from './work-item-project'

/** While the other side owes a turn and the feed is not live, how often a board looks for it. */
export const AGENT_TURN_POLL_MS = 800
export const IDLE_POLL_MS = 4000

/**
 * A game board's state and the way it acts, for every game whose table is one project.
 *
 * Every request names the project the board BELONGS to (`useWorkItemProjectId`), so a board kept
 * mounted in another window reads its own project's game, never the one on screen elsewhere. The
 * other side's turn arrives through its tool; the store feed nudges the board the
 * moment it lands (`useStoreSnapshot`). Only while that feed is not live does the board look for
 * itself — quickly while `quick` says the other side is playing, slowly otherwise.
 */
export function useTableGame<T>(options: {
  miniApp: string
  /** The router's mount path, `/rpc/<app>`; the game is read at `<route>/game`. */
  route: string
  schema: z.ZodType<T>
  active: boolean
  quick: (snapshot: T | null) => boolean
  quickMs?: number
  failureMessage: string
}) {
  const { route, quick: quickWhen, quickMs = AGENT_TURN_POLL_MS } = options
  const projectId = useWorkItemProjectId()
  const table = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
  const [quick, setQuick] = useState(false)
  const polled = useStoreSnapshot({
    miniApp: options.miniApp,
    projectId,
    path: `${route}/game${table}`,
    schema: options.schema,
    intervalMs: quick ? quickMs : IDLE_POLL_MS,
    // A board that belongs to no project has no game to read.
    active: options.active && projectId !== null,
    failureMessage: options.failureMessage,
  })
  // The polling pace follows the snapshot it produced, so it is adjusted while rendering: React
  // re-renders at once with the new pace, and nothing waits for an effect.
  const owed = quickWhen(polled.snapshot)
  if (owed !== quick) setQuick(owed)

  const { send } = polled
  /** POST `body` to `<route>/game/<action>`; the route answers with the new game. */
  const act = useCallback(
    (action: string, body: object) => send(body, { path: `${route}/game/${action}${table}` }),
    [send, route, table],
  )

  return {
    ...polled,
    /** Whether this board belongs to a project — a board opened outside one has no table. */
    hasTable: projectId !== null,
    act,
  }
}
