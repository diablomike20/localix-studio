import { spawn } from 'node:child_process'

import { childEnv } from '../../lib/login-shell-env'
import { createStreamTextDecoder } from '../../lib/stream-text'

/**
 * CLAUDE CODE'S OWN PLUGIN COMMANDS (`claude plugin …`), the one way Localix installs, switches
 * and removes a plugin: it never writes Claude Code's files itself. A command runs through this
 * port so tests answer it with a fake; the real one spawns `claude` on the login shell's PATH
 * (`childEnv`), as a terminal the person opens would find it.
 */

export interface ClaudeRunResult {
  code: number
  stdout: string
  stderr: string
}

/** Runs `claude <args>` in `cwd` (the scope of a project install is the folder it runs in). */
export type RunClaude = (
  args: readonly string[],
  options: { cwd: string },
) => Promise<ClaudeRunResult>

/** What the Store says when there is no `claude` to run. */
export const CLAUDE_MISSING = 'Claude Code is not installed'
/** A shell's answer for a command it cannot find; the real port answers it for a missing binary. */
export const COMMAND_NOT_FOUND = 127
/** How long one command may take: a marketplace is cloned, a plugin copied. */
const COMMAND_MS = 180_000

export function createRunClaude(opts: { command?: string; timeoutMs?: number } = {}): RunClaude {
  const command = opts.command ?? 'claude'
  const timeoutMs = opts.timeoutMs ?? COMMAND_MS
  return (args, { cwd }) =>
    new Promise((resolve) => {
      let stdout = ''
      let stderr = ''
      const child = spawn(command, [...args], {
        cwd,
        env: childEnv(),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
      const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
      // One decoder per stream: a character split across two reads arrives whole.
      const decodeOut = createStreamTextDecoder()
      const decodeErr = createStreamTextDecoder()
      child.stdout.on('data', (chunk: Buffer) => (stdout += decodeOut(chunk)))
      child.stderr.on('data', (chunk: Buffer) => (stderr += decodeErr(chunk)))
      child.once('error', (error: NodeJS.ErrnoException) => {
        clearTimeout(timer)
        resolve({
          code: error.code === 'ENOENT' ? COMMAND_NOT_FOUND : -1,
          stdout,
          stderr: stderr || error.message,
        })
      })
      child.once('close', (code, signal) => {
        clearTimeout(timer)
        resolve({
          code: code ?? -1,
          stdout,
          stderr:
            signal === 'SIGKILL' ? `${stderr}\nTimed out after ${timeoutMs / 1000} s` : stderr,
        })
      })
    })
}

export type ClaudeOutcome = { ok: true } | { ok: false; message: string; missing?: true }

/** One printed line, when it is the JSON object holding a command's `outcome`. */
function outcomeLine(line: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(line.trim())
    return value && typeof value === 'object' && 'outcome' in value
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

const lastLine = (text: string) =>
  text
    .trim()
    .split(/\r?\n/)
    .findLast((line) => line.trim() !== '')
    ?.trim()

/**
 * What a command said it did. With `--json` Claude Code prints one line holding `outcome`: done
 * when it is `ok`, or when the plugin already was as asked (installed, or not there to uninstall).
 * Without one, the exit status says, and the last line it printed is why it failed.
 */
export function outcomeOf(result: ClaudeRunResult): ClaudeOutcome {
  if (result.code === COMMAND_NOT_FOUND)
    return { ok: false, message: CLAUDE_MISSING, missing: true }
  const said = result.stdout
    .split(/\r?\n/)
    .reverse()
    .map(outcomeLine)
    .find((line) => line !== null)
  if (!said) {
    if (result.code === 0) return { ok: true }
    const why = lastLine(result.stderr) ?? lastLine(result.stdout)
    return { ok: false, message: why ?? `claude exited with ${result.code}` }
  }
  const already =
    said.alreadyInGoalState === true ||
    said.failureCode === 'already_in_goal_state' ||
    said.failureCode === 'not_installed'
  if (said.outcome === 'ok' || already) return { ok: true }
  return {
    ok: false,
    message: typeof said.message === 'string' ? said.message : `claude exited with ${result.code}`,
  }
}

/** The JSON a listing command printed, or null when it printed none or `claude` is missing. */
export function jsonOf(result: ClaudeRunResult): unknown {
  if (result.code !== 0) return null
  try {
    return JSON.parse(result.stdout)
  } catch {
    return null
  }
}
