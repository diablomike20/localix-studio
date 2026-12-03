import { describe, expect, test } from 'bun:test'

import { updateSecretMetadataRequestSchema } from './contracts'

// A metadata patch is value-free and names at least one field.
describe('a Vault metadata patch', () => {
  test('the route needs at least one metadata field', () => {
    expect(updateSecretMetadataRequestSchema.safeParse({ expectedVersion: 1 }).success).toBe(false)
    const ok = updateSecretMetadataRequestSchema.safeParse({ expectedVersion: 1, tags: [' a '] })
    expect(ok.success && ok.data).toEqual({ expectedVersion: 1, tags: ['a'] })
    expect(
      updateSecretMetadataRequestSchema.safeParse({ expectedVersion: 1, title: 'x', extra: 1 })
        .success,
    ).toBe(false)
  })
})
