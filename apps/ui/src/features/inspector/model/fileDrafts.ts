/**
 * Unsaved-buffer drafts, keyed by owning session + resolved file path — module
 * state that OUTLIVES a FileTab unmount. The editor grid renders only the ACTIVE
 * tab of a group, so switching tabs unmounts the editor component; without this
 * store the unsaved buffer died with it and the user's edits silently vanished.
 * Session ownership is load-bearing: two non-isolated sessions can resolve the
 * same absolute path but must not adopt each other's editor drafts. Now:
 *
 *  - while a buffer is DIRTY, `useFileEditor` mirrors it here on every change;
 *  - when it goes clean (saved / reloaded / discarded), the draft is cleared;
 *  - on mount, a fresh load ADOPTS a matching draft over the disk content (the
 *    disk snapshot stays the save baseline, so the buffer re-opens dirty and the
 *    normal save / conflict machinery applies).
 *
 * Never persisted — a page reload starts clean (matching the previous,
 * pre-draft behavior).
 */

export interface FileDraftSnapshot {
  content: string
  baseContent: string
  baseHash: string
}

const drafts = new Map<string, { content: string; baseline?: Omit<FileDraftSnapshot, 'content'> }>()

/** Collision-safe owner key shared by drafts and the editor's reload coordinator. */
export function fileEditorOwnerKey(projectId: string, path: string): string {
  return JSON.stringify([projectId, path])
}

/** Mirror a dirty buffer (called on every change while dirty — Map.set is cheap). */
export function setFileDraft(
  projectId: string,
  path: string,
  content: string,
  baseline?: Omit<FileDraftSnapshot, 'content'>,
): void {
  if (projectId && path) drafts.set(fileEditorOwnerKey(projectId, path), { content, baseline })
}

/** Drop a draft once its buffer is clean again (saved / adopted / discarded). */
export function clearFileDraft(projectId: string, path: string): void {
  drafts.delete(fileEditorOwnerKey(projectId, path))
}

/** The unsaved draft for a path, or undefined when the buffer was clean. */
export function getFileDraft(projectId: string, path: string): string | undefined {
  return drafts.get(fileEditorOwnerKey(projectId, path))?.content
}

/** A move carries the original concurrency token; adopting a newer disk hash would lose guards. */
export function getFileDraftSnapshot(
  projectId: string,
  path: string,
): FileDraftSnapshot | undefined {
  const draft = drafts.get(fileEditorOwnerKey(projectId, path))
  return draft?.baseline ? { ...draft.baseline, content: draft.content } : undefined
}
