import { describe, expect, test } from 'bun:test'

import { composeCapabilities, resolveCapabilities } from './resolve'
import type { Rule } from './capability-rule'
import type { CapabilityRuleRepository } from './rule-repository'

const rule = (action: string, effect: Rule['effect'], resource = '*'): Rule => ({
  action,
  resource,
  effect,
})

/** A repository backed by a plain map, keyed by person. */
function fakeRepo(rows: Record<string, Rule[]>): CapabilityRuleRepository {
  return { read: async (userId) => rows[userId] ?? [] }
}

describe('what the resolver reads', () => {
  test("one person's rules never reach another", async () => {
    const repo = fakeRepo({ u1: [rule('mini-app:kanban', 'deny')] })
    const first = await resolveCapabilities(repo, { userId: 'u1' })
    const second = await resolveCapabilities(repo, { userId: 'u2' })
    expect(first.verdict('mini-app', 'kanban').effect).toBe('deny')
    expect(second.verdict('mini-app', 'kanban').effect).toBe('allow')
  })

  test('the deciding rule comes back with the verdict', async () => {
    const resolved = await resolveCapabilities(
      fakeRepo({ u1: [rule('mini-app:kanban', 'deny')] }),
      {
        userId: 'u1',
      },
    )
    expect(resolved.verdict('mini-app', 'kanban').rule?.action).toBe('mini-app:kanban')
    expect(resolved.verdict('mini-app', 'chess').rule).toBeUndefined()
  })
})

test('the last matching rule decides, so an exception follows the rule it excepts', () => {
  const resolved = composeCapabilities([
    rule('mini-app:*', 'ask', 'untrusted'),
    rule('mini-app:kanban', 'allow'),
  ])
  expect(resolved.verdict('mini-app', 'chess', 'untrusted').effect).toBe('ask')
  expect(resolved.verdict('mini-app', 'kanban', 'untrusted').effect).toBe('allow')
})
