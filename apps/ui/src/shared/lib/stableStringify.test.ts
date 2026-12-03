import { describe, expect, test } from 'bun:test'

import { stableStringify } from './stableStringify'

describe('stableStringify', () => {
  test('equal objects written in different key orders give the same text', () => {
    expect(stableStringify({ b: 1, a: { d: [1, 2], c: null } })).toBe(
      stableStringify({ a: { c: null, d: [1, 2] }, b: 1 }),
    )
  })

  test('an undefined value is a string, and drops out of an object as JSON does', () => {
    expect(stableStringify(undefined)).toBe('undefined')
    expect(stableStringify([undefined])).not.toBe(stableStringify([]))
    expect(stableStringify({ a: 1, b: undefined })).toBe(stableStringify({ a: 1 }))
  })
})
