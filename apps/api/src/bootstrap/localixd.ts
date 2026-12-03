/**
 * Studio's chats: localixd's sessions, through Localix Code's chat core hosted here
 * (`features/localixd/host.ts`). The daemon runs the person's own agents (Claude Code, Codex, any
 * ACP agent); Studio keeps no runtime of its own. The folders new chats start in are the
 * person's projects, told again whenever a project changes; the same read keeps each project's
 * folder at hand, so a mini app's wake finds the chat open in it ({@link wake}).
 */
import { dirname, join } from 'node:path'

import { createLocalixdHost } from '../features/localixd/host'
import type { RealtimeChat } from '../features/realtime/ws'
import { localixVersion } from '../lib/app-version'
import type { InfraPhase } from './infra'
import type { WorkspacePhase } from './workspace'

export async function createLocalixdPhase(
  { env, logger }: Pick<InfraPhase, 'env' | 'logger'>,
  { projectsService }: Pick<WorkspacePhase, 'projectsService'>,
) {
  const version = localixVersion() ?? '0.0.0'
  const host = await createLocalixdHost({
    log: {
      debug: (msg) => logger.debug({ event: 'localixd', msg }),
      info: (msg) => logger.info({ event: 'localixd', msg }),
      warn: (msg) => logger.warn({ event: 'localixd', msg }),
      error: (msg) => logger.error({ event: 'localixd', msg }),
    },
    stateFile: join(dirname(env.LOCALIX_DB_FILE), 'localixd-chats.json'),
    daemonPath: env.LOCALIXD_PATH ?? '',
    version,
  })
  let folders = new Map<string, string>()
  /** Tells the core the projects' folders: the first is where a new chat starts. */
  const tellWorkspace = async (): Promise<void> => {
    const { projects } = await projectsService.listProjects(env.LOCALIX_DEFAULT_USER_ID)
    folders = new Map(projects.map((project) => [project.id, project.workingDir]))
    host.workspace(projects.map((project) => project.workingDir).filter(Boolean))
  }
  /** A mini app's wake into the chat open in the project's folder; false when none is open. */
  const wake = (projectId: string, text: string): boolean => {
    const folder = folders.get(projectId)
    return folder !== undefined && host.wake(folder, text)
  }
  /** The chat pages as the socket reaches them: a page of a project's window sees that folder. */
  const chat: RealtimeChat = {
    attach: (view, page, project) =>
      host.attach(view, page, () => (project === null ? null : folders.get(project) || null)),
    page: host.page,
    closed: host.closed,
  }
  await tellWorkspace().catch((error: unknown) =>
    logger.warn({ event: 'localixd.workspace_failed', error: String(error) }),
  )
  return { localixd: host, chat, tellWorkspace, wake }
}
