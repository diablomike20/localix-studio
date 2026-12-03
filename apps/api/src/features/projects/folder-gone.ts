import { isDefaultProject } from './default-project'
import type { createProjectsRepository, ProjectRecord } from './repository'
import { workspaceFolderState } from './workspace-folder'

/**
 * A project whose folder is not there any more is deleted.
 *
 * No guessing where the folder went and no re-pointing: a folder that was moved, renamed, deleted,
 * unplugged or made unreadable ends the project, the same soft delete as "Remove project". Its
 * row stays, so opening the same folder again (`resolveProjectByPath`) brings the project back.
 * The default project is never deleted: its folder is made on demand.
 *
 * Asked wherever the server meets a project anyway (the project list), so it costs one `stat`
 * and needs no timer.
 *
 * @returns true when the project is gone (deleted now, or before).
 */
export async function forgetProjectIfFolderGone(
  repo: Pick<ReturnType<typeof createProjectsRepository>, 'deleteProject'>,
  project: ProjectRecord,
  at: string,
): Promise<boolean> {
  if (project.deletedAt) return true
  if (isDefaultProject(project)) return false
  if ((await workspaceFolderState(project.workingDir)) === 'present') return false
  await repo.deleteProject(project.userId, project.id, at)
  return true
}
