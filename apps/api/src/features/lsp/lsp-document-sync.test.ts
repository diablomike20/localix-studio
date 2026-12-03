import { expect, test } from 'bun:test'
import type { MessageConnection } from 'vscode-jsonrpc/node'
import { createDocumentSync } from './lsp-document-sync'

test('an editor buffer opens, then changes; it is never announced as a disk change or a save', async () => {
  const file = '/fixture/source.ts'
  const openedFiles = new Map<string, { version: number; text: string }>()
  const calls: string[] = []
  const requested: string[] = []
  const documents = createDocumentSync({
    connection: {
      sendNotification: async (method: string) => {
        calls.push(method)
      },
    } as unknown as MessageConnection,
    openedFiles,
    pushDiagnostics: new Map(),
    pullDiagnostics: new Map(),
    syncKind: 1,
    saveCarriesText: false,
    isDisposed: () => false,
    requestDiagnostics: async (filePath) => {
      requested.push(filePath)
      return { handled: true, matched: true }
    },
  })
  await documents.syncDocument(file, 'first')
  await documents.syncDocument(file, 'second')
  expect(openedFiles.get(file)).toEqual({ version: 1, text: 'second' })
  expect(calls).toEqual(['textDocument/didOpen', 'textDocument/didChange'])
  expect(requested).toEqual([file, file])
  await documents.closeDocument(file)
  expect(openedFiles.has(file)).toBe(false)
  expect(calls.at(-1)).toBe('textDocument/didClose')
})

test('a rejected change keeps its advanced buffer version and close clears state despite failure', async () => {
  const file = '/fixture/source.ts'
  const openedFiles = new Map([[file, { version: 3, text: 'old' }]])
  const pushDiagnostics = new Map([[file, []]])
  const pullDiagnostics = new Map([[file, []]])
  const failure = new Error('notification failed')
  const documents = createDocumentSync({
    connection: {
      sendNotification: async () => {
        throw failure
      },
    } as unknown as MessageConnection,
    openedFiles,
    pushDiagnostics,
    pullDiagnostics,
    syncKind: 2,
    saveCarriesText: true,
    isDisposed: () => false,
    requestDiagnostics: async () => ({ handled: false, matched: false }),
  })
  await expect(documents.syncDocument(file, 'new')).rejects.toThrow(failure)
  expect(openedFiles.get(file)).toEqual({ version: 4, text: 'new' })
  await documents.saveDocument(file)
  await documents.closeDocument(file)
  expect(openedFiles.size).toBe(0)
  expect(pushDiagnostics.size).toBe(0)
  expect(pullDiagnostics.size).toBe(0)
})
