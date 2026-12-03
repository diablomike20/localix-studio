import { describe, expect, test } from 'bun:test'

import { createRunClaude } from './cli'

/**
 * A real child writes one two-byte character in two writes apart in time, so the pipe hands the
 * reader two chunks split inside the character: what a long `claude plugin` answer does to
 * whatever non-ASCII text (a plugin's description, a path) crosses a pipe buffer's edge.
 */
const SPLIT_WRITER = [
  "const bytes = Buffer.from('ñüé', 'utf8')",
  'process.stdout.write(bytes.subarray(0, 1), () => {',
  '  setTimeout(() => {',
  '    process.stdout.write(bytes.subarray(1))',
  '    process.stderr.write(bytes.subarray(0, 1), () =>',
  '      setTimeout(() => process.stderr.write(bytes.subarray(1)), 50))',
  '  }, 50)',
  '})',
].join('\n')

describe('what a `claude` command printed', () => {
  test('a character split across two pipe reads arrives whole, on stdout and stderr', async () => {
    const run = createRunClaude({ command: process.execPath, timeoutMs: 10_000 })
    const result = await run(['-e', SPLIT_WRITER], { cwd: process.cwd() })
    expect(result).toEqual({ code: 0, stdout: 'ñüé', stderr: 'ñüé' })
  })
})
