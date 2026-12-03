import { describe, expect, test } from 'bun:test'

import { restartToUpdate } from './restartToUpdate'

describe('restartToUpdate', () => {
  test('reports the reason when the update did not install, and is no longer busy', async () => {
    const busy: boolean[] = []
    const errors: unknown[][] = []
    await restartToUpdate(
      async () => ({ ok: false, error: 'signature mismatch' }),
      (value) => busy.push(value),
      ((...args: unknown[]) => errors.push(args)) as never,
    )
    expect(busy).toEqual([true, false])
    expect(errors).toEqual([
      ['Could not install the update', { description: 'signature mismatch' }],
    ])
  })
})
