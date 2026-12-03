/**
 * The focused file editor, offered to the chat as implicit context: the same `ActiveEditor` the
 * shared chat's composer shows as a chip (the file, and the lines when some are selected). The
 * visible file tab publishes it; each chat pane forwards it to its page. Holds the latest value so a
 * chat opened later starts with it.
 */
import type { ActiveEditor } from '@localix-ai/code-contracts'

type Listener = (editor: ActiveEditor | null) => void

let current: ActiveEditor | null = null
const listeners = new Set<Listener>()

const same = (a: ActiveEditor | null, b: ActiveEditor | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.path === b.path &&
    a.language === b.language &&
    a.selection?.start === b.selection?.start &&
    a.selection?.end === b.selection?.end)

export function publishActiveEditor(editor: ActiveEditor | null): void {
  if (same(editor, current)) return
  current = editor
  for (const listener of listeners) listener(editor)
}

/** Clear the active editor only if it is still this path's: a later tab may have taken over. */
export function releaseActiveEditor(path: string): void {
  if (current?.path === path) publishActiveEditor(null)
}

export function activeEditor(): ActiveEditor | null {
  return current
}

export function subscribeActiveEditor(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
