/**
 * The person's workspace: their projects and profile, each project's files, the watcher that keeps
 * an open tree live, its language servers and its terminals, and the stream their live frames
 * reach the windows by. A project is Studio's unit of work: its folder is where a terminal opens,
 * a language server roots and a chat of localixd starts.
 */
import path from 'node:path'

import { createProjectFilesService } from '../features/files/service'
import { createFileWatchService } from '../features/fs-watch/service'
import { createLspDocumentService, createLspInstaller, createLspManager } from '../features/lsp'
import { createLspConditions } from '../features/notifications/conditions/lsp'
import { createProjectsService } from '../features/projects/service'
import { createWorkspaceStream } from '../features/realtime/workspace-stream'
import { bunPtyBackend } from '../features/terminal/pty-bun'
import { createTerminalService } from '../features/terminal/service'
import { createUserService } from '../features/user/service'
import { localixHome } from '../lib/env'
import type { InfraPhase } from './infra'

export function createWorkspacePhase({ db, env, logger, notifications }: InfraPhase) {
  const stream = createWorkspaceStream()
  const projectsService = createProjectsService({ db })
  const userService = createUserService({ db })
  /** A project's folder, null when the project is not the user's or has none. */
  const resolveProjectCwd = async (userId: string, projectId: string) =>
    (await projectsService.getProject(userId, projectId).catch(() => null))?.workingDir ?? null
  const requireProjectDir = async (userId: string, projectId: string): Promise<string> =>
    (await projectsService.getProject(userId, projectId)).workingDir
  const fileWatchService = createFileWatchService({
    stream,
    resolveRoot: async (userId, projectId) => {
      const root = await resolveProjectCwd(userId, projectId)
      return root ? { root, local: true } : null
    },
  })
  const files = createProjectFilesService({
    fileOpsCtx: {
      resolveProjectDir: requireProjectDir,
      logger: { error: (...args) => logger.error(...args) },
    },
    fileWatchService,
  })
  // A crashed language server is a low-severity Event Center row until it is ready again. Built-in
  // servers are not shipped: each is installed the first time a file of its language opens.
  const lspManager = createLspManager({
    health: createLspConditions(notifications, env.LOCALIX_DEFAULT_USER_ID),
    installer: createLspInstaller({ root: path.join(localixHome(), 'language-servers') }),
  })
  // The editor's unsaved buffer drives the project's language servers; their diagnostics and
  // states go back on the project's stream.
  const lspDocumentService = createLspDocumentService({
    lspManager,
    resolveProjectRoot: (...args) => files.resolveProjectDir(...args),
    publish: (userId, projectId, push) =>
      stream.publish(userId, projectId, {
        type: 'lsp.diagnostics',
        projectId,
        file: push.file,
        diagnostics: push.diagnostics,
      }),
    publishStatus: (userId, projectId, servers) =>
      stream.publish(userId, projectId, { type: 'lsp.status', projectId, servers }),
    writeFile: (...args) => files.writeFile(...args),
  })
  const terminalService = createTerminalService({
    backend: bunPtyBackend,
    publishLifecycle: (userId, projectId, event) =>
      stream.publish(userId, projectId, { ...event, projectId }),
    publishState: (userId, projectId, event) =>
      stream.publish(userId, projectId, { ...event, projectId }),
    resolveCwd: (...args) => files.resolveProjectDir(...args),
  })
  return {
    stream,
    projectsService,
    userService,
    resolveProjectCwd,
    files,
    fileWatchService,
    lspManager,
    lspDocumentService,
    terminalService,
  }
}

export type WorkspacePhase = ReturnType<typeof createWorkspacePhase>
