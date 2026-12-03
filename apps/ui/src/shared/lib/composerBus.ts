import type { DraftPart } from '@localix-ai/code-contracts'

/**
 * Hands text and context to the chat composer from anywhere in the workbench: a review comment,
 * "fix with the agent" on a diagnostic, a problem from the Event Center.
 *
 * The chat is the shared Localix Code chat: its pane takes the parts as the host's `insert`
 * message, so they land where its caret is, refs as chips. The pane the person used last takes
 * them; with no chat open the request waits a short while for one to mount (a click that opens
 * the chat and sends to it in one go), then is dropped and the caller says so.
 */
export interface ComposerInsert {
  readonly parts: readonly DraftPart[]
}

/** A chat pane taking an insert; `false` when it cannot (it is closing). */
export type ComposerTarget = (insert: ComposerInsert) => boolean

const WAIT_MS = 5_000
const targets: ComposerTarget[] = []
let waiting: {
  insert: ComposerInsert
  resolve: (taken: boolean) => void
  timer: ReturnType<typeof setTimeout>
} | null = null

export const composerBus = {
  /** Resolves true when a chat took the parts. */
  insert(insert: ComposerInsert): Promise<boolean> {
    for (let i = targets.length - 1; i >= 0; i--) {
      if (targets[i]!(insert)) return Promise.resolve(true)
    }
    waiting?.resolve(false)
    if (waiting) clearTimeout(waiting.timer)
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        waiting = null
        resolve(false)
      }, WAIT_MS)
      waiting = { insert, resolve, timer }
    })
  },
  /** A chat pane mounted or was used: it becomes the one inserts go to. */
  attach(target: ComposerTarget): () => void {
    const at = targets.indexOf(target)
    if (at >= 0) targets.splice(at, 1)
    targets.push(target)
    if (waiting && target(waiting.insert)) {
      clearTimeout(waiting.timer)
      waiting.resolve(true)
      waiting = null
    }
    return () => {
      const index = targets.indexOf(target)
      if (index >= 0) targets.splice(index, 1)
    }
  },
}

/** Plain text at the caret. */
export function textPart(text: string): DraftPart {
  return { kind: 'text', text }
}
