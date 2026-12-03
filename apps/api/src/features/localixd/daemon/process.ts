/**
 * The daemon's process: `localixd acp` started by the SDK's `stdioTransport` (literal arguments,
 * no shell, no console window), its stdio the connection's transport, its stderr kept in a ring
 * and streamed to the log, its end reported once (`exited`) after the connection heard it. Never
 * two processes: a start while one runs or is being found is ignored. It is stopped as ACP's stdio
 * transport has it, by closing its input, then asked to stop (`SIGTERM`) and, if still there,
 * killed (`SIGKILL`).
 */
import type { HostEvent } from '@localix-ai/code-core'
import type { Log } from '@localix-ai/code-runtime'
import { watched } from '@localix-ai/code-runtime'
import type { Transport } from '@localix-ai/localixd-sdk'
import type { StdioTransport, TransportEnd } from '@localix-ai/localixd-sdk/node'
import { stdioTransport } from '@localix-ai/localixd-sdk/node'

import { childEnv } from '../../../lib/login-shell-env'
import type { Found } from './find-binary'
import { StderrRing } from './stderr-ring'

export interface DaemonDeps {
  readonly locate: () => Promise<Found>
  readonly emit: (event: HostEvent) => void
  /**
   * A process is being started: connect over its stdio. Settles when the connection will hand
   * nothing more to the core: after the last message before its end, or once it was refused.
   */
  readonly connect: (transport: Transport) => Promise<void>
  readonly log: Log
}

const STOP_GRACE_MS = 3000
const NOTHING = (): void => undefined

/** How a process ended, as `exited` and the log say it. */
interface Ending {
  readonly code: number | null
  readonly signal: string | null
  readonly why: string
  /** What the transport said of a failure, kept with the stderr shown. */
  readonly said: string | null
}

/** Each way a transport ends, as the process's end; the stdio transport ends `exit` or `failed`. */
const ENDINGS: {
  readonly [K in TransportEnd['kind']]: (end: Extract<TransportEnd, { kind: K }>) => Ending
} = {
  exit: ({ code, signal }) => ({ code, signal, why: `code ${code}, signal ${signal}`, said: null }),
  failed: ({ message }) => ({ code: null, signal: null, why: message, said: message }),
  closed: ({ code, reason }) => ({ code, signal: null, why: reason, said: null }),
  detached: () => ({ code: null, signal: null, why: 'let go', said: null }),
}

export class DaemonProcess {
  private stdio: StdioTransport | null = null
  private locating = false
  private ended: Promise<void> = Promise.resolve()
  private readonly ring = new StderrRing()

  constructor(private readonly deps: DaemonDeps) {}

  /** Finds the binary and starts it, unless a process runs or is being found already. */
  async start(): Promise<void> {
    if (this.stdio !== null || this.locating) {
      this.deps.log.debug('localixd is already running; a second start is ignored')
      return
    }
    this.locating = true
    try {
      const found = await this.deps.locate()
      if (found.found) this.launch(found.path, ['acp'])
      else this.deps.emit({ kind: 'missing', searched: found.searched })
    } finally {
      this.locating = false
    }
  }

  /** Closes its input, then `SIGTERM` after the grace period and `SIGKILL`; resolves at its end. */
  stop(): Promise<void> {
    this.stdio?.close({ killAfterMs: STOP_GRACE_MS })
    return this.ended
  }

  private launch(path: string, args: readonly string[]): void {
    this.ring.clear()
    this.deps.log.info(`starting ${path} ${args.join(' ')}`)
    let resolveEnded: () => void = NOTHING
    this.ended = new Promise((resolve) => {
      resolveEnded = resolve
    })
    const report = (reason: unknown): void => {
      const end = reason as TransportEnd
      const { code, signal, why, said } = (ENDINGS[end.kind] as (end: TransportEnd) => Ending)(end)
      if (said !== null) this.ring.push(`${said}\n`)
      this.stdio = null
      this.deps.log.info(`localixd ended: ${why}`)
      this.deps.emit({ kind: 'exited', code, signal, stderr: this.ring.text() })
      resolveEnded()
    }
    const stdio = this.spawn(path, args)
    if (stdio === null) return report({ kind: 'failed', message: `could not start ${path}` })
    this.stdio = stdio
    // The end is told after the connection delivered what arrived before it (wire order).
    const connection: { drained: Promise<void> | null } = { drained: null }
    const heard = (reason: unknown): void => {
      void (connection.drained ?? Promise.resolve()).then(() => report(reason))
    }
    connection.drained = this.deps.connect(watched(stdio, heard))
  }

  private spawn(path: string, args: readonly string[]): StdioTransport | null {
    try {
      return stdioTransport({
        command: path,
        args,
        env: childEnv(),
        windowsHide: true,
        stderr: (text) => {
          for (const line of this.ring.push(text)) this.deps.log.info(`[localixd] ${line}`)
        },
        onDropped: (count) =>
          this.deps.log.error(`${count} line(s) from localixd over 64 MiB were dropped`),
        onSpawn: () => this.deps.emit({ kind: 'spawned' }),
      })
    } catch (error) {
      this.deps.log.error(`localixd: ${error instanceof Error ? error.message : String(error)}`)
      return null
    }
  }
}
