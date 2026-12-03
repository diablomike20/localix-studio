import { InvalidRequestError, NotFoundError } from '../../lib/domain-errors'
import path from 'node:path'
import { access, stat } from 'node:fs/promises'
import type { CreateProjectRequest, Project, UpdateProjectRequest } from './contracts'
import { createProjectsRepository, type ProjectRecord } from './repository'
import { openPath, pickDirectory, pickFiles } from './native-dialogs'
import { createKeyedSerializer } from '../../lib/keyed-serializer'
import { toDto } from './project-record'
import {
  assertProjectDeletable,
  normalizeProjectDir,
  resolveDefaultProject,
} from './default-project'
import { assertAbsolutePath, inspectPath } from './inspect-path'
import { forgetProjectIfFolderGone } from './folder-gone'
import type { ProjectsServiceDeps } from './service-deps'

export type { ProjectsServiceDeps } from './service-deps'

export function createProjectsService(deps: ProjectsServiceDeps) {
  const repo = createProjectsRepository(deps.db)
  const now = deps.now ?? (() => new Date().toISOString())
  const serializeUpdate = createKeyedSerializer()

  // Share find-or-create per user and normalized directory: without a unique working_dir
  // index, independent opens could both miss and race to insert. Keep the promise only
  // while creation is in flight. File-opening results remain per caller; followers reuse
  // the project with created: false.
  const resolveInFlight = new Map<string, Promise<{ project: Project; created: boolean }>>()

  const requireProject = async (userId: string, id: string): Promise<ProjectRecord> => {
    const project = await repo.getProject(userId, id)
    if (!project) {
      throw new NotFoundError('project_not_found', 'Project not found')
    }
    return project
  }

  const createProjectFor = async (
    userId: string,
    input: CreateProjectRequest,
  ): Promise<Project> => {
    const timestamp = now()
    const { seq, id } = await repo.allocateProjectRef(userId)
    const record: ProjectRecord = {
      id,
      seq,
      userId,
      name: input.name.trim(),
      workingDir: input.workingDir.trim(),
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    }
    await repo.insertProject(record)
    return toDto(record)
  }

  return {
    /** The project a session with no explicit one belongs to. See `default-project.ts`. */
    async defaultProject(userId: string): Promise<Project> {
      return toDto(await resolveDefaultProject(repo, userId, now))
    },

    /**
     * Every project, with the default one GUARANTEED to be among them: the workspace has no
     * project-less scope, so an empty roster would leave the client nowhere to land. Uses the
     * same find-or-create a session takes, so the two cannot mint two rows for one directory.
     */
    async listProjects(userId: string): Promise<{ projects: Project[] }> {
      await resolveDefaultProject(repo, userId, now)
      const rows = await repo.listProjects(userId)
      // A project whose folder is gone is deleted here, so the list (read at every start and on
      // every project change) never offers it.
      const at = now()
      const gone = await Promise.all(rows.map((row) => forgetProjectIfFolderGone(repo, row, at)))
      return { projects: rows.filter((_, i) => !gone[i]).map(toDto) }
    },

    async createProject(userId: string, input: CreateProjectRequest): Promise<Project> {
      return createProjectFor(userId, input)
    },

    /**
     * Find-or-create a project for an absolute directory path — the backend of
     * `localix .` / `localix <dir>`. Matches an existing project by its normalized
     * workingDir; otherwise mints one named after the directory's basename. Idempotent:
     * repeated `localix .` in the same directory reuses the same project.
     */
    async resolveProjectByPath(
      userId: string,
      inputPath: string,
    ): Promise<{ project: Project; created: boolean; filePath: string | null }> {
      // A project's workingDir is the scope every tool resolves against, so a RELATIVE one is
      // incoherent for every caller — `localix .` included — not merely unsafe.
      // `normalizeProjectDir` uses `path.normalize`, which collapses `..` without making the
      // result absolute, so
      // without this a `localix://open?path=../../etc` deep link minted a project rooted at a
      // path that means something different in every process that reads it. The grammar in
      // `deepLink.ts` rejects it too; this is the layer that has to hold, because the same
      // endpoint serves the trusted CLI and an untrusted URL handler and cannot tell them apart.
      assertAbsolutePath(inputPath)
      // A FILE input resolves the project from its parent dir and is returned as
      // filePath so the UI opens a lightweight editor tab; a DIRECTORY (or a path
      // that doesn't exist / can't be stat'd) resolves the project directly.
      const normalizedInput = normalizeProjectDir(inputPath)
      let workingDir = normalizedInput
      let filePath: string | null = null
      try {
        if ((await stat(normalizedInput)).isFile()) {
          workingDir = normalizeProjectDir(path.dirname(normalizedInput))
          filePath = normalizedInput
        }
      } catch {
        // Non-existent / unreadable — treat the input as a directory path.
      }

      // A concurrent resolve for the same dir is mid-flight — share its create
      // (this caller only found the project) rather than racing a second one.
      const key = `${userId}\n${workingDir}`
      const inflight = resolveInFlight.get(key)
      if (inflight) return { project: (await inflight).project, created: false, filePath }

      const task = (async (): Promise<{ project: Project; created: boolean }> => {
        // ALL projects, soft-deleted ones included. Re-opening a directory you deleted REVIVES
        // that project rather than minting a second one for the same path: its sessions still
        // point at it (their `project_id` is not nullable) and its capability rules are still
        // filed under its scope, so a fresh row would strand both behind a project the user can
        // no longer see. `created` stays false — the user is coming back to something.
        // A live project at the path wins over a deleted one that once had it (a project
        // re-pointed at a folder a deleted project used to own).
        const rows = (await repo.listAllProjects(userId)).filter(
          (r) => normalizeProjectDir(r.workingDir) === workingDir,
        )
        const existing = rows.find((r) => !r.deletedAt) ?? rows[0]
        if (existing) {
          if (existing.deletedAt) await repo.restoreProject(userId, existing.id)
          return { project: toDto({ ...existing, deletedAt: null }), created: false }
        }
        const name = path.basename(workingDir) || workingDir
        return { project: await createProjectFor(userId, { name, workingDir }), created: true }
      })()
      resolveInFlight.set(key, task)
      try {
        const { project, created } = await task
        return { project, created, filePath }
      } finally {
        resolveInFlight.delete(key)
      }
    },

    /** Classify a path as a file or a directory without touching any project (`inspect-path.ts`). */
    inspectPath: (_userId: string, inputPath: string) => inspectPath(inputPath),

    async getProject(userId: string, id: string): Promise<Project> {
      const record = await requireProject(userId, id)
      return toDto(record)
    },

    async updateProject(userId: string, id: string, patch: UpdateProjectRequest): Promise<Project> {
      return serializeUpdate(`${userId}\n${id}`, async () => {
        const existing = await requireProject(userId, id)
        const current = toDto(existing)
        const updatedAt = now()

        const updateData: Partial<Omit<ProjectRecord, 'id' | 'userId' | 'createdAt'>> = {
          ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
          updatedAt,
        }

        await repo.updateProject(userId, id, updateData)

        return {
          ...current,
          ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
          updatedAt,
        }
      })
    },

    /**
     * SOFT delete — the row, its sessions and its capability scope all stay.
     *
     * A session's `projectId` is not nullable, so a hard delete could only orphan its
     * conversations into the global capability scope (the conflation the default project
     * exists to end) or take them with it. Hiding the project is what "delete" actually means
     * here, and re-opening the same directory brings everything back (`resolveProjectByPath`).
     */
    async deleteProject(userId: string, id: string): Promise<void> {
      assertProjectDeletable(await requireProject(userId, id))
      await repo.deleteProject(userId, id, now())
    },

    pickDirectory,
    pickFiles,

    async openProjectDirectory(userId: string, id: string): Promise<{ opened: true }> {
      const project = await requireProject(userId, id)
      try {
        await access(project.workingDir)
      } catch {
        throw new InvalidRequestError(
          'project_directory_not_found',
          'Project folder does not exist',
        )
      }
      return openPath(project.workingDir)
    },
  }
}
