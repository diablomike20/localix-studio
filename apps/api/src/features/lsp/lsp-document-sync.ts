import type { MessageConnection } from 'vscode-jsonrpc/node'
import { languageIdForPath } from './lsp-languages'
import { minimalEdit } from './lsp-incremental'
import { TEXT_DOCUMENT_SYNC_INCREMENTAL, fileUri } from './lsp-protocol'
import { WATCHED_CHANGE_CODE, type LspWatchedFileChange } from './lsp-watched-files'

interface DocumentSyncPorts {
  connection: MessageConnection
  openedFiles: Map<string, { version: number; text: string }>
  pushDiagnostics: { delete(filePath: string): boolean }
  pullDiagnostics: { delete(filePath: string): boolean }
  syncKind: number | undefined
  saveCarriesText: boolean
  isDisposed: () => boolean
  requestDiagnostics: (filePath: string) => Promise<{ handled: boolean; matched: boolean }>
  /** The server's own language id for a file (a plugin's `extensionToLanguage`). */
  languageIdFor?: (filePath: string) => string | undefined
}

/** Synchronize editor buffers with the server through the document lifecycle. */
export function createDocumentSync({
  connection,
  openedFiles,
  pushDiagnostics,
  pullDiagnostics,
  syncKind,
  saveCarriesText,
  isDisposed,
  requestDiagnostics,
  languageIdFor,
}: DocumentSyncPorts) {
  /**
   * Editor path: push a buffer with didOpen/didChange and return once it is dispatched, so
   * hover and navigation are not held behind diagnostics, which settle asynchronously.
   *
   * The buffer changed, not the file, so no `workspace/didChangeWatchedFiles` and no didSave:
   * the spec defines the watcher notification for changes to the file on disk, and a server
   * told otherwise re-reads the path and finds the STALE unsaved content on every 150ms editor
   * sync; a didSave per keystroke made check-on-save servers (rust-analyzer's `cargo check`)
   * start a full check on every pause in typing. The editor announces real saves through
   * `saveDocument`.
   */
  async function syncDocument(filePath: string, content: string): Promise<void> {
    if (isDisposed()) return

    const languageId = languageIdFor?.(filePath) ?? languageIdForPath(filePath)
    const opened = openedFiles.get(filePath)

    if (opened === undefined) {
      await connection.sendNotification('textDocument/didOpen', {
        textDocument: { uri: fileUri(filePath), languageId, version: 0, text: content },
      })
      openedFiles.set(filePath, { version: 0, text: content })
      pushDiagnostics.delete(filePath)
      pullDiagnostics.delete(filePath)
    } else {
      const next = opened.version + 1
      openedFiles.set(filePath, { version: next, text: content })

      // When the server accepts ranged edits, send the actual DELTA. The previous
      // text is right here, so the whole buffer never has to go back over the wire:
      // measured at 1.04 MB per sync for a 1 MB file, which is what a 150ms typing
      // debounce turns into ~7 MB/s of JSON-RPC.
      const delta =
        syncKind === TEXT_DOCUMENT_SYNC_INCREMENTAL ? minimalEdit(opened.text, content) : null
      await connection.sendNotification('textDocument/didChange', {
        textDocument: { uri: fileUri(filePath), version: next },
        contentChanges:
          syncKind === TEXT_DOCUMENT_SYNC_INCREMENTAL
            ? // `null` means the text is unchanged; an empty change list is the
              // correct way to say "this version carries no edit".
              delta
              ? [delta]
              : []
            : [{ text: content }],
      })
    }

    // Ask for a pull report; a push-only server answers through its push callback.
    void requestDiagnostics(filePath).catch(() => {})
  }

  // The BODY rides along only if the server asked for it: `text` is spec'd as conditional
  // on `save.includeText`, so a server that did not declare it discards the copy while we
  // pay to serialize and ship the whole buffer a second time (didChange already carried it).
  async function sendDidSave(filePath: string, content: string): Promise<void> {
    await connection.sendNotification('textDocument/didSave', {
      textDocument: { uri: fileUri(filePath) },
      ...(saveCarriesText ? { text: content } : {}),
    })
  }

  /** The editor wrote its buffer to disk: announce the save for an open document. */
  async function saveDocument(filePath: string): Promise<void> {
    const opened = openedFiles.get(filePath)
    if (isDisposed() || !opened) return
    await sendDidSave(filePath, opened.text).catch(() => {})
  }

  // Tell the server the editor closed the file: drop its open state and stale
  // diagnostics so a re-open re-syncs cleanly and counts don't leak.
  async function closeDocument(filePath: string): Promise<void> {
    if (isDisposed() || !openedFiles.has(filePath)) return
    openedFiles.delete(filePath)
    pushDiagnostics.delete(filePath)
    pullDiagnostics.delete(filePath)
    try {
      await connection.sendNotification('textDocument/didClose', {
        textDocument: { uri: fileUri(filePath) },
      })
    } catch {
      /* ignore — server may be gone */
    }
  }

  // Disk changes from the workspace watcher (see `lsp-watched-files.ts`). A file this client
  // holds OPEN is left out: its editor buffer is the server's truth (see `syncDocument`),
  // and announcing it would make the server re-read a disk copy that may lack
  // the unsaved edit; the editor reloads it on `fs.changed` and resyncs through didChange.
  async function notifyWatchedFiles(changes: readonly LspWatchedFileChange[]): Promise<void> {
    if (isDisposed()) return
    const closed = changes.filter((change) => !openedFiles.has(change.path))
    if (!closed.length) return
    await connection.sendNotification('workspace/didChangeWatchedFiles', {
      changes: closed.map((c) => ({ uri: fileUri(c.path), type: WATCHED_CHANGE_CODE[c.type] })),
    })
  }

  return { syncDocument, saveDocument, closeDocument, notifyWatchedFiles }
}
