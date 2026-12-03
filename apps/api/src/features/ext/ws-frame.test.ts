import { describe, expect, test } from 'bun:test'

import { parseFrame, splitAddressed } from './ws-frame'

describe('parseFrame', () => {
  test('an rpc reply is its own kind', () => {
    expect(parseFrame('r\n{"id":"1","ok":true}')).toEqual({
      kind: 'rpc',
      json: '{"id":"1","ok":true}',
    })
  })

  test('every other tag is a tagged frame with the rest as its payload', () => {
    expect(parseFrame('n\n{"a":1}')).toEqual({ kind: 'frame', tag: 'n', json: '{"a":1}' })
    expect(parseFrame('c\nview-1\n{"kind":"snapshot"}')).toEqual({
      kind: 'frame',
      tag: 'c',
      json: 'view-1\n{"kind":"snapshot"}',
    })
  })

  test('a tag longer than one character, or no newline, is no frame', () => {
    expect(parseFrame('rx\n{}')).toBeNull()
    expect(parseFrame('r{}')).toBeNull()
    expect(parseFrame('')).toBeNull()
  })
})

describe('splitAddressed', () => {
  test('splits the address line from the JSON', () => {
    expect(splitAddressed('PRJ-1\n{"type":"x"}')).toEqual({
      address: 'PRJ-1',
      json: '{"type":"x"}',
    })
    expect(splitAddressed('\n{"type":"x"}')).toEqual({ address: '', json: '{"type":"x"}' })
  })

  test('a payload with no address line is refused', () => {
    expect(splitAddressed('{"type":"x"}')).toBeNull()
  })
})
