import { useEffect, useState } from 'react'

/**
 * The project scope the mini app contribution store should describe — the route's, EXCEPT across a
 * home route, which never stays: once the projects are read it redirects to the last project or
 * the default one (`useProjectRoute`).
 *
 * Treating the cold `/` as the global scope made the rail flicker at launch: the restored frame
 * (project P's mini apps) was discarded, the global set fetched and published, then emptied again
 * at the redirect. Holding keeps the scope the store already has: on a cold launch that is the
 * frame's own project, so when the redirect lands on P nothing is discarded.
 *
 * `undefined` means no scope has settled yet (a cold launch still on `/`): the caller neither
 * prepares a scope nor starts a sync. The hold is bounded: the redirect follows one read of the
 * projects, so past this the redirect is not coming and the route's own scope is the honest answer.
 */
const HOME_SCOPE_HOLD_MS = 8_000

export function useSettledContribScope(
  routeProjectId: string | null,
  onHomeRoute: boolean,
): string | null | undefined {
  const [lapsed, setLapsed] = useState(false)
  // A new home visit gets a fresh hold (render-phase reset, not an effect: no extra pass).
  if (!onHomeRoute && lapsed) setLapsed(false)
  useEffect(() => {
    if (!onHomeRoute) return
    const timer = setTimeout(() => setLapsed(true), HOME_SCOPE_HOLD_MS)
    return () => clearTimeout(timer)
  }, [onHomeRoute])
  const holding = onHomeRoute && !lapsed
  const [settled, setSettled] = useState<string | null | undefined>(
    holding ? undefined : routeProjectId,
  )
  if (!holding && settled !== routeProjectId) setSettled(routeProjectId)
  return holding ? settled : routeProjectId
}
