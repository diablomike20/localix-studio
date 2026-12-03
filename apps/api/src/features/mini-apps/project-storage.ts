import { mkdir, readdir, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { defaultDbFile, localixHome, resolveDbFile } from '../../lib/env'

/**
 * THE ONE PLACE A MINI APP KEEPS DATA THAT BELONGS TO ONE PROJECT — and the guarantee that it goes
 * when that project does.
 *
 * Not inside the project's own folder: that is the person's repository, and a board or a game is
 * the mini app's, not theirs to commit. So project data has its OWN tree, keyed by project first:
 *
 *   ~/.localix/project-data/<project id>/<mini app name>/
 *
 * Deleting a project removes `project-data/<id>` ({@link discardProjectData}) for every mini app at
 * once, without knowing which mini apps wrote there — a new mini app is covered the day it ships,
 * and no mini app can opt out by forgetting.
 */

const SAFE_MINI_APP_NAME = /^[a-z0-9][a-z0-9._-]{0,127}$/

/**
 * A startup sweep asks only its own database which projects exist. Sharing the production
 * directory with an alternate database therefore deletes production data as "orphaned".
 * Keep the established default path, but give every alternate DB its own sibling directory.
 */
export function projectDataRoot(databaseFile = resolveDbFile()): string {
  const database = resolve(databaseFile)
  return database === resolve(defaultDbFile())
    ? join(localixHome(), 'project-data')
    : `${database}.project-data`
}

/** One project's folder: every mini app's data for it lives beneath. */
export function projectDataDir(projectId: string, root = projectDataRoot()): string {
  if (!projectId.trim()) throw new Error('A project id is required')
  // Encoded, so an id can never name a path outside its own folder ("..", "a/b").
  return join(root, encodeURIComponent(projectId))
}

export function miniAppProjectDataDir(
  app: string,
  projectId: string,
  root = projectDataRoot(),
): string {
  if (!SAFE_MINI_APP_NAME.test(app)) throw new Error('Invalid mini app name')
  return join(projectDataDir(projectId, root), app)
}

/**
 * The mini app's folder for a project, created on first use. `authorize` runs FIRST and rejects a
 * project the user does not own or that no longer exists — before anything touches the disk, so
 * a stale id can never recreate the folder of a deleted project.
 */
export async function resolveMiniAppProjectDataDir(options: {
  app: string
  userId: string
  projectId: string
  authorize: (userId: string, projectId: string) => Promise<unknown>
  root?: string
}): Promise<string> {
  await options.authorize(options.userId, options.projectId)
  const directory = miniAppProjectDataDir(options.app, options.projectId, options.root)
  await mkdir(directory, { recursive: true })
  return directory
}

/**
 * Remove every mini app's data for `projectIds` — the projects just deleted. Runs
 * after the project rows are gone, so the ownership check above already refuses these ids and
 * nothing can write the folders back. Best-effort per folder: a folder that will not delete (an
 * open handle) must not fail the deletion of the project itself, nor stop the others from being
 * removed.
 */
export async function discardProjectData(
  projectIds: readonly string[],
  root = projectDataRoot(),
): Promise<void> {
  await Promise.all(
    projectIds.map((id) =>
      rm(projectDataDir(id, root), { recursive: true, force: true }).catch(() => {}),
    ),
  )
}

/**
 * Remove the data of projects that no longer exist — the backstop behind {@link
 * discardProjectData}, run once at startup.
 *
 * Deletion removes a project's folder, but two things can still leave one behind: the process
 * dying between the rows going and the folder going, and a request that passed its ownership
 * check an instant before the deletion and wrote after it. Neither can be ruled out by ordering
 * alone, so the invariant — a folder here belongs to a live project — is restored by reconciling
 * against the database.
 *
 * FAIL-CLOSED: `existing` answers which ids are live; if it throws, nothing is removed, because a
 * failed lookup is not proof a project is gone. Returns the ids whose folders were removed.
 */
export async function sweepOrphanProjectData(input: {
  existing: (projectIds: readonly string[]) => Promise<ReadonlySet<string>>
  root?: string
}): Promise<string[]> {
  const root = input.root ?? projectDataRoot()
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const ids = entries.flatMap((entry) => {
    if (!entry.isDirectory()) return []
    try {
      return [decodeURIComponent(entry.name)]
    } catch {
      return []
    }
  })
  if (ids.length === 0) return []
  const live = await input.existing(ids)
  const orphans = ids.filter((id) => !live.has(id))
  await discardProjectData(orphans, root)
  return orphans
}

/**
 * The folders `app` already has, one per project, without creating any: what a mini app's
 * cross-project cleanup walks (a deleted agent unassigned from every board).
 */
export async function listMiniAppProjectDataDirs(
  app: string,
  root = projectDataRoot(),
): Promise<{ projectId: string; dir: string }[]> {
  if (!SAFE_MINI_APP_NAME.test(app)) throw new Error('Invalid mini app name')
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const found = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isDirectory()) return []
      let projectId: string
      try {
        projectId = decodeURIComponent(entry.name)
      } catch {
        return []
      }
      const dir = join(root, entry.name, app)
      const present = await stat(dir).then(
        (info) => info.isDirectory(),
        () => false,
      )
      return present ? [{ projectId, dir }] : []
    }),
  )
  return found.flat()
}
