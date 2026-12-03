import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'

import { expandHome } from '../../../lib/home-path'
import type { FileReadLog } from './file-read-failure'

import { localEnvironment } from '../env/environments/local'
import { assertWorkspaceFolder } from '../../projects/workspace-folder'

/**
 * The shared preamble every file operation of a project starts from. Owning it in one place keeps
 * the three operation families (content I/O, tree mutations, search) independent of how a project
 * resolves into its folder.
 */

/** What the file operations need of the projects they work in. */
export interface FileOpsContext {
  /** The project's folder, with the ownership check (rejects for a project the user does not own). */
  resolveProjectDir: (userId: string, projectId: string) => Promise<string>
  /** The wall clock a snapshot is judged against; tests move it forward. */
  now?: () => number
  /** The home directory `~` names; the process's own unless a test gives one. */
  homeDir?: string
  /** Byte caps of a read (viewer, editor); the production ones unless a test gives small ones. */
  readCaps?: { view: number; edit: number }
  /** Where a read that failed for no reason the person can act on is recorded (`api.log`). */
  logger?: FileReadLog
}

/**
 * Shared per-op preamble: the project's folder and the local execution environment. Every file
 * operation starts from this pair, so this is where a project folder that was moved or deleted is
 * refused (409 `workspace_folder_*`, projects/workspace-folder.ts) instead of each operation
 * failing in its own words on a path that is not there.
 */
export const openProjectEnv = async (ctx: FileOpsContext, userId: string, projectId: string) => {
  const dir = await ctx.resolveProjectDir(userId, projectId)
  await assertWorkspaceFolder(dir)
  return { env: localEnvironment, dir }
}

/**
 * Resolve a possibly-relative path against the project's folder. `~` and `~/…` are the home
 * directory, as a shell reads them: a reply that names `~/Desktop/logs.zip` means that file, and
 * joining it to the project folder pointed at `<project>/~/Desktop/logs.zip`, which never exists.
 */
export const resolveAgainst = (dir: string, p: string, home: string = homedir()): string => {
  const expanded = expandHome(p, home)
  return path.isAbsolute(expanded) ? expanded : path.resolve(dir, expanded)
}

/** sha256 hex of a UTF-8 string — the optimistic-concurrency token for edits. */
export const contentHash = (content: string): string =>
  createHash('sha256').update(content, 'utf8').digest('hex')
