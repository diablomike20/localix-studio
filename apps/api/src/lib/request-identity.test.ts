import { describe, expect, test } from 'bun:test'

import { requestQueryKeys, resolveRequestUserId } from './request-identity'

const DEFAULT = 'local-user'

describe('resolveRequestUserId — the self-asserted identity boundary', () => {
  test('an absent header falls back to the default user', () => {
    expect(resolveRequestUserId(undefined, DEFAULT)).toBe(DEFAULT)
  })

  test('a real id is used verbatim (trimmed)', () => {
    expect(resolveRequestUserId('alice', DEFAULT)).toBe('alice')
    expect(resolveRequestUserId('  alice  ', DEFAULT)).toBe('alice')
  })

  // ── THE FIX: a DEGENERATE header must never become `''`. `??` alone let it through. ──
  test('a blank/whitespace header is treated as absent → default, never the empty string', () => {
    for (const raw of ['', ' ', '   ', '\t', '\n', '\t \n']) {
      const resolved = resolveRequestUserId(raw, DEFAULT)
      expect(resolved).toBe(DEFAULT)
      expect(resolved).not.toBe('') // the vector: '' is falsy and impersonates the internal caller
    }
  })
})

/**
 * The fail-open this closes. A guard that trusts an `undefined` caller as internal and checks
 * ownership with `if (callerUserId)` would read a blank `x-user-id` header, resolved to `''`, as
 * that trusted caller and skip the check. The entry guarantee closes the whole class at once: a
 * resolved request identity is always TRUTHY, so every downstream `if (callerUserId)` engages its
 * ownership branch. Mutation-check: revert `resolveRequestUserId` to `rawHeader ?? defaultUserId`
 * and the blank cases below go `''` — RED.
 */
describe('a blank request identity cannot pass for the internal caller', () => {
  test('a resolved request identity is always truthy', () => {
    for (const raw of ['', '   ', '\t', undefined, 'alice']) {
      expect(Boolean(resolveRequestUserId(raw, DEFAULT))).toBe(true)
    }
  })
})

describe('requestQueryKeys', () => {
  test('reports which parameters were present, in a stable order', () => {
    expect(requestQueryKeys({ sessionId: 's', projectId: 'p' })).toBe('projectId,sessionId')
    expect(requestQueryKeys({ projectId: 'p', sessionId: 's' })).toBe('projectId,sessionId')
  })

  test('distinguishes a scoped read from an unscoped one', () => {
    expect(requestQueryKeys({})).toBe('')
    expect(requestQueryKeys({ projectId: 'PRJ-2' })).toBe('projectId')
  })

  // The guard that matters: this server's OAuth callback receives `?code=&state=`, so a
  // future "just log the whole query string" would write authorization codes to disk.
  test('never carries a value, including the OAuth callback secrets', () => {
    const logged = requestQueryKeys({ code: 'authorization-code', state: 'csrf-state' })
    expect(logged).toBe('code,state')
    expect(logged).not.toContain('authorization-code')
    expect(logged).not.toContain('csrf-state')
  })
})
