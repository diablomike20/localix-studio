/**
 * What a message's chips are read from before the core sends them (`resolveDraft`): a file's
 * lines from disk, a repository's changes, a commit and a branch through git. Studio's terminals,
 * problems and GitHub are not offered as chips yet, so their readers answer nothing.
 */
import { readFile } from 'node:fs/promises'

import type { ChangeScope, Lines } from '@localix-ai/code-contracts'
import type { ContextReaders, Log } from '@localix-ai/code-runtime'

import { gitIn } from '../../lib/git-in'

/** The diff each scope names, as `git diff` arguments. */
const DIFF_ARGS: Readonly<Record<ChangeScope, readonly string[]>> = {
  working: ['diff', 'HEAD'],
  staged: ['diff', '--cached'],
}

async function lines(path: string, range: Lines): Promise<string | null> {
  const text = await readFile(path, 'utf8').catch(() => null)
  if (text === null) return null
  return text
    .split('\n')
    .slice(range.start - 1, range.end)
    .join('\n')
}

export function contextReaders(log: Log): ContextReaders {
  return {
    lines,
    problems: async () => '',
    terminal: async () => null,
    changes: (folder, scope) => gitIn(folder)([...DIFF_ARGS[scope]]),
    commit: (folder, hash) => gitIn(folder)(['show', '--stat', '--patch', hash]),
    branch: (folder, base) => gitIn(folder)(['log', '--patch', '--reverse', `${base}...HEAD`]),
    github: async () => null,
    log: (text) => log.warn(text),
  }
}
