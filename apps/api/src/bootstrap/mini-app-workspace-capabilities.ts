import type { MiniAppHostServices } from '@localixai/mini-app-sdk/backend'

/** What the two workspace seams read: the user's projects. */
export interface WorkspacePorts {
  listProjects: (
    userId: string,
  ) => Promise<readonly { id: string; name: string; workingDirectory: string | null }[]>
  /** A project's folder, or null for a project the user does not own. */
  resolveProjectCwd: (userId: string, projectId: string) => Promise<string | null>
}

/**
 * The two workspace capabilities a mini app backend may hold.
 *
 * They are deliberately SEPARATE seams rather than one. `workspaceScope` answers "where does this
 * id live?" for an id the caller already has — the narrow thing a project-scoped
 * backend needs. `workspaces` also ENUMERATES, which a backend working across the user's projects
 * cannot avoid: it is handed nothing but a userId. Folding enumeration into the
 * scope host would hand every consumer of a narrow resolver the ability to list a whole workspace.
 */
export function workspaceCapabilities(
  ports: WorkspacePorts,
): Pick<MiniAppHostServices, 'workspaceScope' | 'workspaces'> {
  const projectRoot = async (userId: string, projectId: string) =>
    ports.resolveProjectCwd(userId, projectId).catch(() => null)
  return {
    workspaceScope: { resolveProjectRoot: projectRoot },
    workspaces: {
      listProjects: async (userId) => ports.listProjects(userId).catch(() => []),
      resolveProjectDirectory: projectRoot,
    },
  }
}
