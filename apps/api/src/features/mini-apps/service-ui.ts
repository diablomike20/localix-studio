import { localixWorkspaceDir } from '../../lib/env'
import { errorMessage } from '../../lib/errors'
import { ConflictError, NotFoundError, UnavailableError } from '../../lib/domain-errors'
import { readMiniAppIcon } from './app-icon'
import { readMiniAppScreenshot } from './app-store-page'
import type { MiniAppCatalog } from './catalog'
import type { InvokeMiniAppUiActionRequest } from './contracts-contributions'
import type { MiniAppServiceDeps } from './service'
import { jsonValueWithinCap } from './ui-action-json'

/**
 * The parts of the mini app service a view calls into: its action on its own backend, its icon and
 * screenshots. Split from `service.ts` so each stays readable.
 */
export interface MiniAppServiceScope {
  deps: MiniAppServiceDeps
  catalogFor: (userId: string, projectId: string) => Promise<{ catalog: MiniAppCatalog }>
  cwdFor: (userId: string, projectId: string) => Promise<string | null>
}

/** A view's call into its own backend; the host binds identity, scope and folder. */
export async function invokeMiniAppUiAction(
  { deps, catalogFor, cwdFor }: MiniAppServiceScope,
  userId: string,
  input: InvokeMiniAppUiActionRequest,
) {
  if (!deps.invokeUiAction)
    throw new UnavailableError('mini_app_ui_actions_unavailable', 'UI actions are unavailable')
  const projectId = input.projectId ?? ''
  const { catalog } = await catalogFor(userId, projectId)
  if (!catalog.enabled.some(({ app }) => app.name === input.app && app.projectId === projectId))
    throw new NotFoundError(
      'mini_app_not_enabled',
      `Mini app "${input.app}" is not enabled in this scope`,
    )
  const projectCwd = projectId ? await cwdFor(userId, projectId) : null
  try {
    const result = await deps.invokeUiAction({
      app: input.app,
      action: input.action,
      payload: jsonValueWithinCap(input.payload, 'UI action payload'),
      context: {
        userId,
        projectId,
        cwd: projectCwd ?? localixWorkspaceDir(),
        viewId: input.viewId,
      },
    })
    return { result: jsonValueWithinCap(result, 'UI action result') }
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code
    if (code === 'not_available')
      throw new NotFoundError('mini_app_ui_action_not_found', errorMessage(err))
    if (code === 'ambiguous')
      throw new ConflictError('mini_app_ui_action_ambiguous', errorMessage(err))
    if (code === 'timeout')
      throw new UnavailableError('mini_app_ui_action_timeout', errorMessage(err))
    throw err
  }
}

/** An installed mini app's own icon, by the scope it is installed in. */
export async function readInstalledMiniAppIcon(
  { catalogFor }: MiniAppServiceScope,
  userId: string,
  input: { app: string; projectId?: string | null },
) {
  const projectId = input.projectId ?? ''
  const entry = (await catalogFor(userId, projectId)).catalog.find(input.app, projectId)
  if (!entry) throw new NotFoundError('mini_app_not_found', `No mini app named "${input.app}"`)
  return readMiniAppIcon(entry.app)
}

/** One of an installed mini app's own screenshots, by its index in the manifest. */
export async function readInstalledMiniAppScreenshot(
  { catalogFor }: MiniAppServiceScope,
  userId: string,
  input: { app: string; index: number; projectId?: string | null },
) {
  const projectId = input.projectId ?? ''
  const entry = (await catalogFor(userId, projectId)).catalog.find(input.app, projectId)
  if (!entry) throw new NotFoundError('mini_app_not_found', `No mini app named "${input.app}"`)
  return readMiniAppScreenshot(entry.app, input.index)
}
