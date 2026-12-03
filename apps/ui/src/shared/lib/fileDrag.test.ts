import { describe, expect, test } from 'bun:test'
import { fileUri, pathOfFileUri, readFileDrag } from './fileDrag'

const transfer = (data: Record<string, string>) => ({ getData: (type: string) => data[type] ?? '' })

describe('file drags', () => {
  test('a path survives the trip through a URI, spaces and all', () => {
    const path = '/Users/me/my project/a#b.ts'
    expect(pathOfFileUri(fileUri(path))).toBe(path)
  })

  test('a Windows path keeps its drive letter', () => {
    expect(pathOfFileUri(fileUri('C:\\work\\a.ts'))).toBe('C:/work/a.ts')
  })

  test('a URI list yields only file paths', () => {
    const list = ['# comment', fileUri('/a/b.ts'), 'https://example.com', fileUri('/c')].join(
      '\r\n',
    )
    expect(readFileDrag(transfer({ 'text/uri-list': list }))).toEqual(['/a/b.ts', '/c'])
  })

  test('a drag with no URI list carries no paths', () => {
    expect(readFileDrag(transfer({ 'text/plain': '/a' }))).toEqual([])
  })
})
