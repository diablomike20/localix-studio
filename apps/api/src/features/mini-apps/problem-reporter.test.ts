import { describe, expect, it } from 'bun:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeContext } from './native-context'
import type { MiniAppProblem } from '@localixai/mini-app-sdk/backend'

/** A context creates its mini app's state and data roots under this home, never the real one. */
const TEST_HOME = join(tmpdir(), 'localix-mini-app-problem-home')

/**
 * The problem channel. The fact worth pinning is the point of the design: the mini app NAME is
 * bound by the host, so a mini app can only ever speak as itself.
 */
describe('ctx.reportProblem', () => {
  const problem: MiniAppProblem = { source: 'webhook', message: 'It broke', detail: 'raw' }

  it('binds the mini app name and passes the problem through untouched', () => {
    const seen: Array<[string, MiniAppProblem]> = []
    const ctx = makeContext(
      'acme-notifier',
      '/mini-apps/acme-notifier',
      {},
      () => {},
      '/work',
      'u1',
      TEST_HOME,
      undefined,
      (appName, p) => seen.push([appName, p]),
    )
    ctx.reportProblem?.(problem)
    expect(seen).toEqual([['acme-notifier', problem]])
  })

  it('is absent when the caller binds no reporter', () => {
    const ctx = makeContext('sample', '/mini-apps/sample', {}, () => {}, '/work', 'u1', TEST_HOME)
    // Only Settings inspection builds a context like this: every load that runs mini app code
    // binds `miniAppProblemReporter` (see `notifications/conditions/miniApps.test.ts`).
    expect(ctx.reportProblem).toBeUndefined()
  })
})
