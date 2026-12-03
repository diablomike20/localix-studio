import { useCallback } from 'react'
import { useLatestRef } from '@/shared/lib/useLatestRef'
import { backendClient } from '@/shared/api/client'
import type { EditorPosition, EditorCodeAction } from '@/shared/ui/code-editor/CodeEditor'
import type { LspCodeAction } from '@/shared/api/contracts'
import { languageFromPath } from '@/shared/ui/diff'
import { useUserSettings } from '@/shared/lib/user-settings/useUserSettings'
import { useWorkItemVisible } from '@localixai/mini-app-sdk/ui/visibility'

/**
 * The LSP language-feature providers the editor calls (hover, completion,
 * signature help, definition, references), all wired to the backend over the
 * realtime socket and keyed by the resolved absolute path. They no-op (resolve
 * empty) until a session + open file exist. `flushDocument` sends the live buffer
 * to the language server when it is ahead, and runs before every request.
 */
export function useFileLsp(
  projectId: string | null | undefined,
  editPath: string,
  flushDocument?: () => void,
) {
  const workItemVisible = useWorkItemVisible()
  const { settings } = useUserSettings()
  // Whether a contributed per-line-authorship source may run at all. The setting is the editor's
  // (it governs a gutter the editor draws); who can answer it is not.
  const lineAuthorshipEnabled = settings.editorSettings?.gitBlame?.enabled ?? true
  // Scrollbar overview-ruler markers — default ON (passive visual aid).
  const scrollbarMarkersEnabled = settings.editorSettings?.editorScrollbarMarkers?.enabled ?? true
  // Bracket-pair colorization ("rainbow brackets") — default ON (passive visual aid).
  const bracketColorizationEnabled =
    settings.editorSettings?.bracketPairColorization?.enabled ?? true
  // Format-on-save — run the
  // LSP formatter on the buffer at save time. Default ON.
  const formatOnSaveEnabled = settings.editorSettings?.editorSave?.formatOnSave ?? true
  // Every request below is answered against the document the language server holds. The
  // buffer reaches it on a short debounce (`useFileEditor`), so a completion asked for in the
  // same tick as the keystroke that triggered it was answered for the text BEFORE that
  // keystroke. `ask` sends the buffer first when it is ahead — the socket keeps the two in
  // order and the server's sync barrier holds the request behind the change.
  const flushRef = useLatestRef(flushDocument)
  const ask = useCallback(
    <T>(fallback: T, run: (session: string, file: string) => Promise<T>): Promise<T> => {
      if (!projectId || !editPath) return Promise.resolve(fallback)
      flushRef.current?.()
      return run(projectId, editPath)
    },
    [projectId, editPath, flushRef],
  )
  const hoverSource = useCallback(
    (pos: EditorPosition) => ask(null, (s, f) => backendClient.lspHover(s, f, pos)),
    [ask],
  )
  const completionSource = useCallback(
    (pos: EditorPosition) => ask([], (s, f) => backendClient.lspCompletion(s, f, pos)),
    [ask],
  )
  const signatureHelpSource = useCallback(
    (pos: EditorPosition) => ask(null, (s, f) => backendClient.lspSignatureHelp(s, f, pos)),
    [ask],
  )
  const definitionSource = useCallback(
    (pos: EditorPosition) => ask([], (s, f) => backendClient.lspDefinition(s, f, pos)),
    [ask],
  )
  const definitionTargetSource = useCallback(
    async (file: string, signal: AbortSignal) => {
      if (!projectId) return null
      const target = await backendClient.getFileContent(projectId, file, { full: true, signal })
      if (target.truncated || target.encoding === 'base64') return null
      return { content: target.content, language: languageFromPath(target.path || file) }
    },
    [projectId],
  )
  const implementationSource = useCallback(
    (pos: EditorPosition) => ask([], (s, f) => backendClient.lspImplementation(s, f, pos)),
    [ask],
  )
  const typeDefinitionSource = useCallback(
    (pos: EditorPosition) => ask([], (s, f) => backendClient.lspTypeDefinition(s, f, pos)),
    [ask],
  )
  const referencesSource = useCallback(
    (pos: EditorPosition) => ask([], (s, f) => backendClient.lspReferences(s, f, pos)),
    [ask],
  )
  const documentHighlightSource = useCallback(
    (pos: EditorPosition) => ask([], (s, f) => backendClient.lspDocumentHighlight(s, f, pos)),
    [ask],
  )
  const inlayHintSource = useCallback(
    (range: { start: EditorPosition; end: EditorPosition }) =>
      ask([], (s, f) => backendClient.lspInlayHint(s, f, range)),
    [ask],
  )
  const documentColorSource = useCallback(
    () => ask([], (s, f) => backendClient.lspDocumentColor(s, f)),
    [ask],
  )
  const prepareRenameSource = useCallback(
    (pos: EditorPosition) => ask(null, (s, f) => backendClient.lspPrepareRename(s, f, pos)),
    [ask],
  )
  const renameSource = useCallback(
    (pos: EditorPosition, newName: string) =>
      ask({ changedFiles: [], files: [] }, (s, f) => backendClient.lspRename(s, f, pos, newName)),
    [ask],
  )
  const formatSource = useCallback(
    () =>
      ask(null, (s, f) =>
        backendClient.lspFormatDocument(s, f, { tabSize: 2, insertSpaces: true }),
      ),
    [ask],
  )
  const codeActionSource = useCallback(
    (
      range: { start: EditorPosition; end: EditorPosition },
      kinds?: string[],
      trigger?: 'invoked' | 'automatic',
    ): Promise<EditorCodeAction[]> =>
      ask([], (s, f) => backendClient.lspCodeAction(s, f, range, kinds, trigger)),
    [ask],
  )
  const applyCodeActionSource = useCallback(
    (action: EditorCodeAction) =>
      // The action round-trips verbatim — it IS the LspCodeAction the server sent.
      ask({ changedFiles: [], files: [] }, (s, f) =>
        backendClient.lspApplyCodeAction(s, f, action as unknown as LspCodeAction),
      ),
    [ask],
  )

  return {
    /** Whether a contributed per-line-authorship gutter may render for this file. */
    lineAuthorshipEnabled: workItemVisible && lineAuthorshipEnabled,
    hoverSource: workItemVisible ? hoverSource : undefined,
    completionSource: workItemVisible ? completionSource : undefined,
    signatureHelpSource: workItemVisible ? signatureHelpSource : undefined,
    scrollbarMarkersEnabled,
    bracketColorizationEnabled,
    formatOnSaveEnabled,
    definitionSource: workItemVisible ? definitionSource : undefined,
    definitionTargetSource: workItemVisible ? definitionTargetSource : undefined,
    implementationSource: workItemVisible ? implementationSource : undefined,
    typeDefinitionSource: workItemVisible ? typeDefinitionSource : undefined,
    referencesSource: workItemVisible ? referencesSource : undefined,
    documentHighlightSource: workItemVisible ? documentHighlightSource : undefined,
    inlayHintSource: workItemVisible ? inlayHintSource : undefined,
    documentColorSource: workItemVisible ? documentColorSource : undefined,
    prepareRenameSource: workItemVisible ? prepareRenameSource : undefined,
    renameSource: workItemVisible ? renameSource : undefined,
    // Autosave deliberately survives a tab switch and may need the formatter while
    // hidden; useFileEditor closes the LSP document again after that save settles.
    formatSource,
    codeActionSource: workItemVisible ? codeActionSource : undefined,
    applyCodeActionSource: workItemVisible ? applyCodeActionSource : undefined,
  }
}
