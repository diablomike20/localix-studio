import type { AgentToolResult } from './agent-tool'

/**
 * Shared utilities handed to every mini app as `ctx.helpers` — the patterns every
 * native mini app used to copy-paste (config coercion, the standard error-result
 * shape, the abort+timeout controller dance, JSON state files). A mini app may
 * still inline its own copies (older mini apps keep working), but new code should
 * reach for these. The host (`apps/api`) implements this interface.
 */
export interface MiniAppHelpers {
  /** Coerce a config value to a finite number without the `|| default` trap (0 / "0" are valid). */
  configNumber(value: unknown, fallback: number): number
  /** Coerce a config value to a boolean ("true"/"1" are true). */
  configBoolean(value: unknown, fallback: boolean): boolean
  /** Coerce a config value to a non-empty trimmed string, else the fallback. */
  configString(value: unknown, fallback?: string): string
  /** The standard error tool-result shape (content + `error` payload). */
  errorResult(
    content: string,
    opts?: { userMessage?: string; retryable?: boolean },
  ): AgentToolResult
  /**
   * Link the agent's abort signal with a timeout: returns a signal that aborts
   * when EITHER fires. Call `dispose()` in a finally block; `didTimeout()`
   * distinguishes "timed out" from "user aborted" in the error message.
   */
  withTimeoutSignal(
    parent: AbortSignal | undefined,
    timeoutMs: number,
  ): {
    signal: AbortSignal
    didTimeout(): boolean
    dispose(): void
  }
  /**
   * Read a JSON file, returning `fallback` when it is missing or unparsable.
   * The parsed value is `unknown` on purpose — the file's contents are whatever
   * happens to be on disk, not the fallback's type. Pass a type guard to get `T`
   * back SOUNDLY: the guard runs against the parsed value, and a file that fails
   * it takes the same `fallback` path as a missing one.
   */
  readJson(filePath: string, fallback?: unknown): Promise<unknown>
  readJson<T>(filePath: string, fallback: T, isValid: (value: unknown) => value is T): Promise<T>
  /** Write a JSON file (parent dirs created). */
  writeJson(filePath: string, value: unknown): Promise<void>
}
