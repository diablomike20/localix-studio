import type { MiniAppRouteScope } from '@localixai/mini-app-sdk/backend'

/**
 * WHERE a mini app route call is happening, resolved per request from its `?projectId=`.
 *
 * The project id is passed on ONLY when the user owns a project by that id: `c.env.projectId` is
 * a live project, or `''`. A mini app that keys its data by project (a board, a game) never
 * re-checks it, and a stale or foreign id cannot reach — or recreate — another project's data.
 *
 * The working directory climbs the same ladder the rest of the app does — the project's, else the
 * fallback — so a mini app that keeps state in the workspace lands in the directory the terminal
 * and the file tools see.
 */
export async function resolveMiniAppRouteScope(input: {
  userId: string
  request: Request
  resolveProjectCwd: (userId: string, projectId: string) => Promise<string | null | undefined>
  fallbackCwd: string
}): Promise<MiniAppRouteScope> {
  const requested = new URL(input.request.url).searchParams.get('projectId')?.trim() ?? ''
  const projectCwd = requested ? await input.resolveProjectCwd(input.userId, requested) : null
  return {
    userId: input.userId,
    projectId: projectCwd ? requested : '',
    cwd: projectCwd ?? input.fallbackCwd,
  }
}
