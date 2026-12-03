import { describe, expect, test } from 'bun:test'

import { parseFrame, splitAddressed } from './frameParser'

describe('parseFrame — rpc + generic frames', () => {
  test('rpc frame returns the json tail', () => {
    expect(parseFrame('r\n{"id":"1","ok":true}')).toEqual({
      kind: 'rpc',
      json: '{"id":"1","ok":true}',
    })
  })

  test('generic subsystem frame returns the tag + json tail', () => {
    expect(parseFrame('p\n{"kind":"pod","action":"ADDED"}')).toEqual({
      kind: 'frame',
      tag: 'p',
      json: '{"kind":"pod","action":"ADDED"}',
    })
  })

  test('a workspace frame keeps its address line in the payload for the caller to split', () => {
    expect(parseFrame('w\nproject-1\n{"type":"fs.changed"}')).toEqual({
      kind: 'frame',
      tag: 'w',
      json: 'project-1\n{"type":"fs.changed"}',
    })
  })

  test('rpc/generic-frame with no newline → null', () => {
    expect(parseFrame('r')).toBeNull()
    expect(parseFrame('p')).toBeNull()
  })
})

describe('parseFrame — generic frame / empty', () => {
  test('a non-reserved leading byte is a generic subsystem frame', () => {
    expect(parseFrame('x\n{}')).toEqual({ kind: 'frame', tag: 'x', json: '{}' })
  })
  test('empty / multi-char tag before newline → null', () => {
    expect(parseFrame('')).toBeNull()
    // A leading token longer than one char (newline not at index 1) is not a frame.
    expect(parseFrame('xy\n{}')).toBeNull()
  })
})

describe('splitAddressed', () => {
  test('splits the address line from the json', () => {
    expect(splitAddressed('project-1\n{"a":1}')).toEqual({ address: 'project-1', json: '{"a":1}' })
  })

  test('an empty address is the user’s own, and a payload without a newline has none', () => {
    expect(splitAddressed('\n{}')).toEqual({ address: '', json: '{}' })
    expect(splitAddressed('{}')).toBeNull()
  })
})
