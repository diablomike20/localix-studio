/**
 * Finding `localixd` on this machine: the search order of `find-binary.ts` over the person's login
 * environment (a desktop app started from the Dock has only the system's short `PATH`), a place
 * counting only when it is an executable file.
 */
import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter } from 'node:path'

import { childEnv } from '../../../lib/login-shell-env'
import { candidates, findBinary, type Found } from './find-binary'

async function isExecutable(path: string): Promise<boolean> {
  try {
    await access(path, constants.X_OK)
    return (await stat(path)).isFile()
  } catch {
    // Not there, or not executable: the search goes on to the next place.
    return false
  }
}

/** The first `localixd` found; `setting` is an explicit path, empty to search. */
export function locateDaemon(setting: string): Promise<Found> {
  const list = candidates({
    setting,
    pathVar: childEnv().PATH ?? '',
    home: homedir(),
    platform: process.platform,
    delimiter,
  })
  return findBinary(list, isExecutable)
}
