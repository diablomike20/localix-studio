import { useCallback, useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import type {
  CompletionSource,
  EditorHandle,
  EditorPosition,
} from '@/shared/ui/code-editor/CodeEditor'
import type { EditorRunContext, FileTabProps } from './fileTabProps'

interface FileTabEditingInput {
  buffer: string
  setBuffer: (value: string) => void
  setCursorLine: (line: number) => void
  editorApiRef: MutableRefObject<EditorHandle | null>
  workItemVisible: boolean
  completionSource: CompletionSource | undefined
  auxCompletionSource: FileTabProps['auxCompletionSource']
  bindRunContext: FileTabProps['bindRunContext']
  onRun: FileTabProps['onRun']
}

/**
 * The buffer-side editor callbacks of a file tab: the buffer on change, caret-line tracking, the aux-completion merge and the Run gesture's context.
 */
export function useFileTabEditing({
  buffer,
  setBuffer,
  setCursorLine,
  editorApiRef,
  workItemVisible,
  completionSource,
  auxCompletionSource,
  bindRunContext,
  onRun,
}: FileTabEditingInput) {
  // The latest buffer, for sources that read it without a re-render.
  const bufferRef = useRef(buffer)
  useEffect(() => {
    bufferRef.current = buffer
  }, [buffer])
  const handleChange = useCallback((value: string) => setBuffer(value), [setBuffer])
  const handleCursorLine = useCallback((line: number) => setCursorLine(line), [setCursorLine])

  // Language integration (SQL .sql files): layer a schema-aware completion source
  // ahead of the LSP one, injecting the live buffer so the aux source stays pure.
  const effectiveCompletionSource = useMemo<CompletionSource | undefined>(() => {
    if (!workItemVisible) return undefined
    if (!auxCompletionSource) return completionSource
    return async (pos: EditorPosition) => {
      const aux = await auxCompletionSource(bufferRef.current, pos)
      const lsp = completionSource ? await completionSource(pos).catch(() => []) : []
      return [...aux, ...lsp]
    }
  }, [workItemVisible, auxCompletionSource, completionSource])

  // Current editor run context (whole text + selection + caret) for the Run gesture.
  const getRunContext = useCallback<() => EditorRunContext>(
    () => ({
      fullText: bufferRef.current,
      selectedText: editorApiRef.current?.getSelectedText() ?? '',
      cursorOffset: editorApiRef.current?.getCursorOffset() ?? 0,
      formatDocument: () => editorApiRef.current?.formatDocument() ?? Promise.resolve(),
    }),
    [editorApiRef],
  )
  // Hand the getter to a docked panel (its Run button) once — getRunContext is stable.
  useEffect(() => {
    bindRunContext?.(getRunContext)
  }, [bindRunContext, getRunContext])
  const handleSubmit = useCallback(() => {
    onRun?.(getRunContext())
  }, [onRun, getRunContext])

  return { handleChange, handleCursorLine, effectiveCompletionSource, handleSubmit }
}
