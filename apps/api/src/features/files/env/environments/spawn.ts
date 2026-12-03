import { spawn } from 'node:child_process'

import { awaitChildGone, releaseChildPipes } from '../../../../lib/child-exit'
import { createStreamTextDecoder } from '../../../../lib/stream-text'
import { killProcessTree, stillRunning } from '../../../../lib/process-tree'

export interface SpawnResult {
  stdout: string
  stderr: string
  exitCode: number
}

export interface SpawnOptions {
  cwd?: string
  timeout?: number
  stdinContent?: string
  signal?: AbortSignal
  /**
   * Skip the output tail cap and keep the COMPLETE stdout. Used for full-file
   * listings — capping would silently truncate the output to its last 2MB.
   */
  uncapped?: boolean
  /**
   * Environment for the child. Defaults to the parent's start-of-process env.
   * The LOCAL backend passes `childEnv()` here so a command gets the user's real
   * login-shell env (repaired PATH + stack vars) even under a bare GUI launch —
   * REQUIRED under Bun, where a no-`env` spawn only sees the process-start
   * snapshot and never later `process.env` mutations (see lib/login-shell-env.ts).
   */
  env?: NodeJS.ProcessEnv
}

/**
 * Spawn a child process and resolve with its captured output. The capture-cap,
 * abort/timeout handling, and the orphaned-pipe grace window live here.
 */
export function spawnToResult(
  cmd: string,
  args: string[],
  opts: SpawnOptions = {},
): Promise<SpawnResult> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: opts.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      // Own a process group so timeout/abort can reap shell descendants too.
      // Without this, killing the shell PID leaves `command &` children alive.
      detached: process.platform !== 'win32',
      windowsHide: true,
    })

    // Bound capture memory: a fast high-volume command (`yes`, `cat /dev/zero |
    // base64`, a runaway log) could otherwise accumulate gigabytes here before the
    // timeout fires and OOM the server. Consumers only ever surface the last
    // ~100KB, so keep a generous tail and trim past a hard cap (amortized — the
    // slice runs at most once per CAPTURE_CAP of data). EXCEPTION: uncapped reads
    // (full-file `cat`) must return complete content, so they skip the cap.
    const CAPTURE_CAP = 2_000_000
    // One decoder per STREAM: `chunk.toString()` decodes each read in isolation, so
    // a multi-byte character straddling two reads became U+FFFD on both sides —
    // silently, in ripgrep matches, bash output and any non-ASCII path.
    const decodeOut = createStreamTextDecoder()
    const decodeErr = createStreamTextDecoder()
    const append = (buf: string, chunk: string): string => {
      const next = buf + chunk
      if (opts.uncapped) return next
      return next.length > CAPTURE_CAP * 2 ? next.slice(-CAPTURE_CAP) : next
    }
    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout = append(stdout, decodeOut(chunk))
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr = append(stderr, decodeErr(chunk))
    })

    if (opts.stdinContent !== undefined) {
      child.stdin?.write(opts.stdinContent)
      child.stdin?.end()
    } else {
      child.stdin?.end()
    }

    let settled = false
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined
    const cleanup = () => {
      if (timeoutHandle) clearTimeout(timeoutHandle)
      opts.signal?.removeEventListener('abort', abort)
    }
    const abort = () => {
      if (settled) return
      settled = true
      // Clear the pending timeout so its closure (and the child reference it pins)
      // can be collected immediately rather than lingering for up to `timeout`s.
      if (timeoutHandle) clearTimeout(timeoutHandle)
      killProcessTree(child.pid, 0, stillRunning(child))
      resolve({ stdout, stderr: stderr + '\n[Aborted]', exitCode: 130 })
    }

    if (opts.signal?.aborted) {
      abort()
      return
    }
    opts.signal?.addEventListener('abort', abort, { once: true })

    if (opts.timeout) {
      timeoutHandle = setTimeout(() => {
        if (settled) return
        settled = true
        cleanup()
        killProcessTree(child.pid, 0, stillRunning(child))
        resolve({
          stdout,
          stderr: stderr + `\n[Timed out after ${opts.timeout}s]`,
          exitCode: 124,
        })
      }, opts.timeout * 1000)
    }

    // "When is the child actually gone?" is `lib/child-exit.ts`'s question, not
    // ours: `'close'` (all stdio EOF) is preferred but a command that backgrounds a
    // child (`... &`, setsid, a build daemon) leaves it holding our inherited stdout
    // pipe, so `'close'` never fires and the call would stall until the timeout —
    // hence the bounded drain after `'exit'`. This file used to re-implement that
    // rule, drain constant and all; it now asks the owner.
    void awaitChildGone(child).then(({ code, error, viaExit }) => {
      if (settled) return
      settled = true
      cleanup()
      if (error) {
        resolve({ stdout, stderr: stderr + `\n${error.message}`, exitCode: -1 })
        return
      }
      // Settled on `'exit'` + drain: something the command left behind still holds
      // the pipes. Stop feeding a wait that is already over (the survivor keeps
      // writing into these closures otherwise), but keep draining so we never EPIPE
      // a process the command left running.
      if (viaExit) releaseChildPipes(child)
      resolve({
        stdout,
        stderr:
          stderr +
          (viaExit
            ? '\n[note: a backgrounded child kept output open; returned on shell exit]'
            : ''),
        exitCode: code ?? -1,
      })
    })
  })
}
