import { describe, expect, test } from 'bun:test'

import { DeadlineExceededError, withTimeout } from './timeout'

describe('withTimeout', () => {
  test('passes through a value that settles before the deadline', () => {
    expect(withTimeout(Promise.resolve('ok'), 1_000)).resolves.toBe('ok')
  })

  test('passes through the original rejection (not a DeadlineExceededError)', () => {
    const boom = new Error('boom')
    expect(withTimeout(Promise.reject(boom), 1_000)).rejects.toBe(boom)
  })

  test('rejects with a DeadlineExceededError when the promise never settles', async () => {
    const never = new Promise<never>(() => {})
    const err = await withTimeout(never, 5, 'usage fetch').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(DeadlineExceededError)
    expect((err as DeadlineExceededError).timeoutMs).toBe(5)
    expect((err as Error).message).toBe('usage fetch timed out after 5ms')
  })

  test('keeps the label-less message contract used by the LSP call sites', async () => {
    const err = await withTimeout(new Promise<never>(() => {}), 5).catch((e: unknown) => e)
    expect((err as Error).message).toBe('Timed out after 5ms')
  })

  test('an abandoned promise rejecting later is handled, not unhandled', async () => {
    let rejectLate!: (e: unknown) => void
    const late = new Promise<never>((_, rej) => {
      rejectLate = rej
    })
    expect(withTimeout(late, 5)).rejects.toBeInstanceOf(DeadlineExceededError)
    rejectLate(new Error('late failure')) // must not crash the process
    await new Promise((r) => setTimeout(r, 0))
  })
})
