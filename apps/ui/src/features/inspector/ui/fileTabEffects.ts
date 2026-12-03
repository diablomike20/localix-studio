/**
 * FileTab's side channels: the grid's dirty dot, live LSP diagnostics, the format-on-save
 * runner, and the editor's live meaning published to the composer. Each is one effect with one
 * owner; FileTab only wires them.
 */
import { useEffect, useMemo, type RefObject } from 'react'
import { applyTextEdits, textDigest } from '@localixai/api/lsp-edits'
import { useProjectDiagnostics } from '@/entities/project'
import { useGridStore } from '@/entities/workspace-grid/model'
import type { EditorDiagnostic, EditorTextSelection } from '@/shared/ui/code-editor/CodeEditor'
import { publishActiveEditor, releaseActiveEditor } from '@/shared/lib/chatEditorContext'
import { toEditorDiagnostic } from './fileTabHelpers'
import type { FormatOnSaveRunner } from './useFileEditor'
import type { useFileLsp } from './useFileLsp'

/** Surface the unsaved-buffer state on the grid tab (dirty dot). Clear on unmount so a
 *  closed/remounted tab never leaves a stale dot behind. */
export function useTabDirtyMark(itemId: string | undefined, dirty: boolean): void {
  useEffect(() => {
    if (!itemId) return
    useGridStore.getState().setItemDirty(itemId, dirty)
    return () => {
      useGridStore.getState().setItemDirty(itemId, false)
    }
  }, [itemId, dirty])
}

/** Live LSP diagnostics for the open file, as the workspace stream delivers them (keyed by the
 *  resolved absolute path). */
export function useFileDiagnostics(
  projectId: string,
  editPath: string | null | undefined,
): EditorDiagnostic[] {
  const byFile = useProjectDiagnostics(projectId)
  const rawDiagnostics = editPath ? byFile?.[editPath] : undefined
  return useMemo<EditorDiagnostic[]>(
    () => (rawDiagnostics ? rawDiagnostics.map(toEditorDiagnostic) : []),
    [rawDiagnostics],
  )
}

/**
 * Keep the format-on-save runner current. When enabled, it asks the LSP formatter for edits to
 * the buffer being saved and applies them in memory, so the save writes the formatted text ONCE.
 * Edits computed for any other text (the digest disagrees) are ignored rather than spliced in.
 * Any miss/error resolves null so the save falls through to the text-cleaned buffer. Disabled →
 * null (no request ever fires).
 */
export function useFormatOnSaveRunner(
  runnerRef: RefObject<FormatOnSaveRunner | null>,
  enabled: boolean,
  formatSource: ReturnType<typeof useFileLsp>['formatSource'],
): void {
  useEffect(() => {
    runnerRef.current = enabled
      ? async (text) => {
          try {
            const edit = await formatSource()
            return edit && edit.digest === textDigest(text)
              ? applyTextEdits(text, edit.edits)
              : null
          } catch {
            return null
          }
        }
      : null
  }, [enabled, formatSource, runnerRef])
}

interface ActiveEditorInput {
  /** The tab is the one on screen in its group. */
  visible: boolean
  editPath: string | null | undefined
  language: string
  selection: EditorTextSelection | null
}

/**
 * The visible file tab is the chat's active editor: the shared chat's composer offers it, and the
 * selected lines, as context (`activeEditorBus`). Released when the tab hides or closes.
 */
export function useActiveEditorContext({
  visible,
  editPath,
  language,
  selection,
}: ActiveEditorInput): void {
  const start = selection?.startLine ?? null
  const end = selection?.endLine ?? null
  useEffect(() => {
    if (!visible || !editPath) return
    publishActiveEditor({
      path: editPath,
      label: editPath.split('/').pop() || editPath,
      language,
      selection: start !== null && end !== null ? { start, end } : null,
    })
  }, [visible, editPath, language, start, end])
  useEffect(() => {
    if (!visible || !editPath) return
    return () => releaseActiveEditor(editPath)
  }, [visible, editPath])
}
