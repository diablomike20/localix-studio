/**
 * localixd installed by Studio, as Localix Code for VS Code installs it: when none is found the
 * first time in a run, it is installed at once by its official installer, which keeps it under
 * `~/.localixd` and links `~/.local/bin/localixd`, a place `locate` searches. The step shows in
 * the chat ("Installing localixd…"), then the daemon is started. Only an install that failed
 * leaves the missing screen up, whose Install runs it again and whose Install from a Terminal
 * types the same command into a Studio terminal (`intents.ts`).
 */
import { execFile } from 'node:child_process'

import { childEnv } from '../../../lib/login-shell-env'

/** The installer every localixd page names; the terminal route types it as it is. */
export const INSTALL_COMMAND = 'curl -fsSL https://dl.localix.ai/install.sh | sh'

const STEP = 'Installing localixd…'
const INSTALL_TIMEOUT_MS = 5 * 60_000

export type InstallResult = { readonly ok: true } | { readonly ok: false; readonly error: string }

export interface InstallerDeps {
  /** Runs the installer to its end. */
  readonly run: () => Promise<InstallResult>
  /** The step for every chat page; null when it is over. */
  readonly setup: (step: string | null) => void
  /** Looks for the daemon again and starts it. */
  readonly start: () => Promise<void>
  /** The core's missing screen. */
  readonly showMissing: (searched: readonly string[]) => void
  readonly log: { readonly warn: (text: string) => void; readonly info: (text: string) => void }
}

export function createInstaller(deps: InstallerDeps) {
  let tried = false
  let running: Promise<void> | null = null
  let step: string | null = null
  const setStep = (next: string | null): void => {
    step = next
    deps.setup(next)
  }

  const install = (): Promise<void> => {
    running ??= (async () => {
      tried = true
      setStep(STEP)
      const result = await deps.run()
      setStep(null)
      if (result.ok) deps.log.info('localixd installed')
      else deps.log.warn(`installing localixd failed: ${result.error}`)
      await deps.start()
    })().finally(() => {
      running = null
    })
    return running
  }

  return {
    /** The daemon was not found: installed at once the first time, else the missing screen. */
    async missing(searched: readonly string[]): Promise<void> {
      if (tried) return deps.showMissing(searched)
      await install()
    },
    /** The missing screen's Install. */
    install,
    /** The step in progress, for a page that opens during it. */
    step: (): string | null => step,
  }
}

/** The official installer through the login shell's `PATH`, which has `curl`. */
export function runInstaller(): Promise<InstallResult> {
  return new Promise((resolve) => {
    execFile(
      '/bin/sh',
      ['-c', INSTALL_COMMAND],
      { env: childEnv(), timeout: INSTALL_TIMEOUT_MS, windowsHide: true },
      (error, _stdout, stderr) => {
        if (error === null) resolve({ ok: true })
        else resolve({ ok: false, error: stderr.trim() || error.message })
      },
    )
  })
}
