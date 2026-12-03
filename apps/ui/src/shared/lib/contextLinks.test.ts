import { describe, expect, test } from 'bun:test'

import { linksInText } from './contextLinks'

describe('linksInText', () => {
  test('a file, a folder and a localix URI become the targets a drag would carry', () => {
    const { links, onlyLinks } = linksInText('@file:src/a.ts @folder:src localix://resource/db/t')
    expect(links.map((link) => link.target)).toEqual([
      { kind: 'file', token: '@file:src/a.ts', label: 'a.ts', attributes: { path: 'src/a.ts' } },
      { kind: 'file', token: '@folder:src', label: 'src', attributes: { path: 'src/' } },
      {
        kind: 'resource',
        token: 'localix://resource/db/t',
        label: 'localix://resource/db/t',
        uri: 'localix://resource/db/t',
      },
    ])
    expect(onlyLinks).toBe(true)
  })

  test('prose around a link is not a link, a repeat counts once, and trailing punctuation drops', () => {
    const { links, onlyLinks } = linksInText('see @file:a.ts, then @file:a.ts.')
    expect(links.map((link) => link.target.token)).toEqual(['@file:a.ts'])
    expect(onlyLinks).toBe(false)
  })

  test('tokens that named the old chats are plain words now', () => {
    expect(linksInText('@session:abc @message:a/b').links).toEqual([])
  })
})
