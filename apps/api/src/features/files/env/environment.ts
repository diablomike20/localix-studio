/**
 * POSIX single-quote wrapping: makes an arbitrary string safe as ONE shell word. Shell-arg
 * escaping for file listings and search — a divergent copy is a
 * command-injection risk, so the implementation lives once in the mini app SDK (shared with mini
 * app backends and the browser) and this module only re-exports it for the server side.
 */
export { shellQuote } from '@localixai/mini-app-sdk/backend'

/**
 * Interpret a ripgrep invocation by exit code so callers can distinguish the
 * three outcomes ripgrep collapses into "empty output":
 *   0 → matches (return stdout)   1 → no matches (return '')   2+/-1 → real error (throw)
 * This is what lets a search report "no matches" vs a broken regex vs "rg missing".
 *
 * Exit 2 is partial-failure, NOT all-or-nothing: rg still streams the matches it
 * DID find to stdout while one unreadable path (macOS-protected dirs like
 * ~/Library/Caches/*, root-owned files) trips a non-fatal error to stderr. When
 * stdout has results, return them rather than throwing away a whole search for a
 * single inaccessible subdir; only a genuinely empty exit-2 (bad regex, missing
 * rg, unreadable root) is surfaced as an error — with its stderr reason intact.
 */
export function interpretRipgrep(result: {
  stdout: string
  stderr: string
  exitCode: number
}): string {
  if (result.exitCode === 0) return result.stdout
  if (result.exitCode === 1) return ''
  if (result.stdout.trim()) return result.stdout
  const message = result.stderr.trim() || `ripgrep failed (exit code ${result.exitCode})`
  throw new Error(message)
}

/** Options for {@link ExecutionEnvironment.searchFiles}. */
export interface SearchFilesOptions {
  /** Ripgrep glob restricting which files are searched. */
  glob?: string
  /** Lines of context printed around each match (ripgrep `-C`). 0/undefined = none. */
  context?: number
  /** Match case-insensitively (ripgrep `--ignore-case`). */
  ignoreCase?: boolean
  /** Let a pattern span lines, `.` matching a newline (ripgrep `--multiline --multiline-dotall`). */
  multiline?: boolean
  /** Only files of this ripgrep type (`--type`, e.g. `ts`, `py`, `rust`). */
  type?: string
  signal?: AbortSignal
  /** Wall-clock cap in SECONDS, matching `spawnToResult`'s own unit. Absent = no cap. */
  timeoutSeconds?: number
}

export interface ExecutionEnvironment {
  /** Read a file. Returns text content or throws. `signal` aborts a large read
   *  (mirrors exec/searchFiles), so a huge file stops loading once nobody waits for it. */
  readFile(path: string, signal?: AbortSignal): Promise<string>
  /** Write full content to a file. Creates parent dirs if needed. */
  writeFile(path: string, content: string): Promise<void>
  /** Run a shell command. Returns { stdout, stderr, exitCode }. `uncapped` keeps the
   *  FULL stdout (the default tail-caps at ~2 MB) — needed for output that must round-trip
   *  intact, e.g. a project's whole file list. */
  exec(
    command: string,
    opts?: {
      cwd?: string
      timeout?: number
      uncapped?: boolean
      signal?: AbortSignal
    },
  ): Promise<{ stdout: string; stderr: string; exitCode: number }>
  /** Search with ripgrep. Returns raw output string. `signal` aborts a long search
   *  (mirrors exec's signal). */
  searchFiles(pattern: string, cwd: string, opts?: SearchFilesOptions): Promise<string>
}
