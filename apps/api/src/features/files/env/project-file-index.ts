import { shellQuote, type ExecutionEnvironment } from './environment'

/**
 * Ceiling on how many paths the searchable index holds. A real ceiling, unlike the
 * byte-level stdout capture cap it replaces: that one kept the TAIL of `rg --files`
 * output past 4 MB, so a large tree lost a silent, unknowable share of its files
 * (measured: 14,611 of 33,094). This one is a path count, it is applied to the
 * FRONT of the walk, and whatever it drops is counted and reported to the caller as
 * `indexTruncated`. Generous enough that no ordinary repo reaches it — a
 * mid-sized monorepo is ~7k files, a large one ~16k.
 */
const MAX_INDEXED_FILES = 100_000

export interface IndexedProjectFiles {
  paths: string[]
  omitted: number
}

export function includeIgnoredRgFlags(): string[] {
  return [
    '--no-ignore-vcs',
    '--glob',
    shellQuote('!**/node_modules/**'),
    '--glob',
    shellQuote('!**/.git/**'),
  ]
}

/**
 * Read the project-relative file index through the run's execution backend.
 * The result is complete up to a documented path-count ceiling; stdout itself
 * is intentionally uncapped so a byte-tail truncation cannot silently lose the
 * beginning of a large tree.
 */
export async function loadProjectFileIndex(
  env: ExecutionEnvironment,
  root: string,
  includeIgnored = false,
): Promise<IndexedProjectFiles> {
  // `-0` NUL-terminates each path: a newline split + trim turned `name.ts ` into a path that
  // does not exist and broke a name with an embedded newline into two.
  const command = ['rg', '--files', '-0', ...(includeIgnored ? includeIgnoredRgFlags() : [])].join(
    ' ',
  )
  const result = await env.exec(command, { cwd: root, uncapped: true })
  if (result.exitCode === 127) throw new Error('ripgrep unavailable')
  if (result.exitCode !== 0 && result.exitCode !== 1 && !result.stdout.trim()) {
    throw new Error(result.stderr.trim() || `ripgrep failed (exit code ${result.exitCode})`)
  }

  const paths = result.stdout.split('\0').filter(Boolean)
  const omitted = Math.max(0, paths.length - MAX_INDEXED_FILES)
  return {
    paths: omitted > 0 ? paths.slice(0, MAX_INDEXED_FILES) : paths,
    omitted,
  }
}
