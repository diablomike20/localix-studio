/**
 * One-way channel for sending a command into a chat's terminal, mirroring `inspectorBus`
 * (chat/code-block → shared ← terminal). A shell code block in the transcript calls
 * `terminal.run({ projectId, command })`; the terminal feature registers the opener (so that
 * chat's terminal tab opens if closed) and each active pane registers its input sender under its
 * own chat. A command that arrives before that chat's pane is connected is held for that chat and
 * flushed the moment its active pane is ready.
 *
 * Keyed by chat on purpose: one app-wide "last active pane" sender pasted a command from chat A's
 * transcript into whichever terminal had registered last — chat B's shell, in chat B's directory.
 *
 * Commands are PASTED (no trailing newline) — the user reviews on the prompt and
 * presses Enter, so nothing auto-executes.
 */

type Sender = (data: string) => void
/** Reveal the terminal tab and attach a pane to an agent-launched job by backend terminal id. */
type JobOpener = (args: { terminalId: string; projectId: string; title?: string }) => void

/** How a backend terminal ended, as the `terminal.finished` frame reports it. */
export interface TerminalExit {
  exitCode: number | null
  interactive?: boolean
  command?: string
  cwd?: string
}
/** Retire a finished terminal's tabs and transcript actions. */
/** Reveal the pane of a terminal a chat owns (an external agent's CLI). */
type OwnedOpener = (projectId: string, terminalId: string, title: string) => void

let opener: ((projectId: string) => void) | null = null
const senders = new Map<string, Sender>()
const pending = new Map<string, string>()
let jobOpener: JobOpener | null = null
let ownedOpener: OwnedOpener | null = null

export const terminal = {
  /** The terminal feature registers how to reveal a chat's terminal tab. */
  setOpener(fn: (projectId: string) => void): () => void {
    opener = fn
    return () => {
      if (opener === fn) opener = null
    }
  },

  /** A chat's active, connected pane registers its stdin writer; flushes that chat's pending. */
  setActiveSender(projectId: string, fn: Sender): () => void {
    senders.set(projectId, fn)
    const queued = pending.get(projectId)
    if (queued !== undefined) {
      pending.delete(projectId)
      fn(queued)
    }
    return () => {
      if (senders.get(projectId) === fn) senders.delete(projectId)
    }
  },

  /** Send a command to a chat's terminal — opening it and queuing if not yet connected. */
  run(args: { projectId: string; command: string }): void {
    // Enforce the paste-don't-execute contract centrally: strip a trailing
    // newline so the command lands on the prompt for review regardless of how
    // the caller formatted it (a code block vs a command card's raw string).
    const text = args.command.replace(/\n+$/, '')
    opener?.(args.projectId)
    const send = senders.get(args.projectId)
    if (send) send(text)
    else pending.set(args.projectId, text)
  },

  /** The terminal feature registers how to reveal + attach an agent job pane. */
  setJobOpener(fn: JobOpener): () => void {
    jobOpener = fn
    return () => {
      if (jobOpener === fn) jobOpener = null
    }
  },

  /** Reveal a chat's terminal tab attached to an agent-launched job (by backend terminal id). */
  openJob(args: Parameters<JobOpener>[0]): void {
    jobOpener?.(args)
  },

  /** The terminal feature registers how to reveal a terminal a chat owns. */
  setOwnedOpener(fn: OwnedOpener): () => void {
    ownedOpener = fn
    return () => {
      if (ownedOpener === fn) ownedOpener = null
    }
  },

  /** Reveal the pane of a chat-owned terminal. No-op until the terminal feature is wired. */
  openOwned(projectId: string, terminalId: string, title: string): void {
    ownedOpener?.(projectId, terminalId, title)
  },
}
