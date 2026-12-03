import type { MutableRefObject } from 'react'
import { baseName } from '@localixai/mini-app-sdk/ui/utilities'
import type { FileHistoryEnhancement } from '@/shared/ui/code-editor/fileEnhancement'
import {
  CodeEditor,
  type CodeEditorProps,
  type EditorHandle,
  type EditorRenameResult,
} from '@/shared/ui/code-editor/CodeEditor'
import { settleLspEdit, type LspEditVerb } from '../model/lspEditResult'
import type { useFileLsp } from './useFileLsp'

/**
 * Rename (F2) and a quick-fix end the same way wherever they were asked from — see
 * `settleLspEdit`. Format needs no handler: Monaco applies the formatter's buffer edits itself.
 *
 * Closes over nothing, so it lives out here rather than being rebuilt per render — and
 * CodeEditor reads these through a per-render props ref, so its identity is free.
 */
const lspEditSettled = (verb: LspEditVerb) => (result: EditorRenameResult) => {
  settleLspEdit(result, verb)
}

type ManagedProps =
  | 'hoverSource'
  | 'signatureHelpSource'
  | 'submitActionLabel'
  | 'onEditorReady'
  | 'filePath'
  | 'definitionSource'
  | 'definitionTargetSource'
  | 'implementationSource'
  | 'typeDefinitionSource'
  | 'referencesSource'
  | 'documentHighlightSource'
  | 'inlayHintSource'
  | 'blameSource'
  | 'scrollbarMarkersEnabled'
  | 'bracketColorizationEnabled'
  | 'documentColorSource'
  | 'prepareRenameSource'
  | 'renameSource'
  | 'onRenameApplied'
  | 'formatSource'
  | 'codeActionSource'
  | 'applyCodeActionSource'
  | 'onCodeActionApplied'
  | 'dirtyDiff'
  | 'hunkSource'
  | 'revertHunkSource'
  | 'onHunkReverted'
  | 'ariaLabel'

type FileCodeEditorProps = Omit<CodeEditorProps, ManagedProps> & {
  path: string
  editPath: string
  lsp: ReturnType<typeof useFileLsp>
  enhancement: FileHistoryEnhancement
  editorApiRef: MutableRefObject<EditorHandle | null>
}

/**
 * The file tab's Monaco editor: LSP providers and contributed history adornments wired around one
 * CodeEditor.
 */
export function FileCodeEditor({
  path,
  editPath,
  lsp,
  enhancement,
  editorApiRef,
  ...editor
}: FileCodeEditorProps) {
  return (
    <CodeEditor
      {...editor}
      dirtyDiff={enhancement.dirtyDiff?.feed}
      hoverSource={lsp.hoverSource}
      signatureHelpSource={lsp.signatureHelpSource}
      submitActionLabel="Run Selection or Statement"
      onEditorReady={(api) => {
        editorApiRef.current = api
      }}
      filePath={editPath}
      definitionSource={lsp.definitionSource}
      definitionTargetSource={lsp.definitionTargetSource}
      implementationSource={lsp.implementationSource}
      typeDefinitionSource={lsp.typeDefinitionSource}
      referencesSource={lsp.referencesSource}
      documentHighlightSource={lsp.documentHighlightSource}
      inlayHintSource={lsp.inlayHintSource}
      blameSource={lsp.lineAuthorshipEnabled ? enhancement.blameSource : undefined}
      scrollbarMarkersEnabled={lsp.scrollbarMarkersEnabled}
      bracketColorizationEnabled={lsp.bracketColorizationEnabled}
      documentColorSource={lsp.documentColorSource}
      prepareRenameSource={lsp.prepareRenameSource}
      renameSource={lsp.renameSource}
      onRenameApplied={lspEditSettled('Renamed')}
      formatSource={lsp.formatSource}
      codeActionSource={lsp.codeActionSource}
      applyCodeActionSource={lsp.applyCodeActionSource}
      onCodeActionApplied={lspEditSettled('Applied fix')}
      hunkSource={enhancement.dirtyDiff?.hunkSource}
      revertHunkSource={enhancement.dirtyDiff?.revertHunk}
      onHunkReverted={enhancement.dirtyDiff?.onHunkReverted}
      ariaLabel={`Editing ${baseName(path)}`}
    />
  )
}
