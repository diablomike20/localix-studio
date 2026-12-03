import { expect, test } from 'bun:test'

import { askAgentForTurn, type Wake } from './agent-turn'

const chat = { userId: 'me', projectId: 'p1' }
const turn = { message: 'Your move.', tools: ['atlas'], key: 'g:3' }

test('a delivered wake shows thinking and carries the chat and turn', async () => {
  const seen: unknown[] = []
  const wake: Wake = async (request) => {
    seen.push(request)
    return { status: 'delivered' }
  }
  expect(await askAgentForTurn(wake, chat, turn, 'T')).toEqual({ since: 'T', status: 'thinking' })
  expect(seen).toEqual([{ userId: 'me', projectId: 'p1', ...turn }])
})

test('an undelivered wake or a load without wake shows why nobody was asked', async () => {
  const refused: Wake = async () => ({ status: 'refused', reason: 'gone' })
  expect(await askAgentForTurn(refused, chat, turn, 'T')).toEqual({
    since: 'T',
    status: 'unreachable',
    reason: 'gone',
  })
  expect((await askAgentForTurn(undefined, chat, turn, 'T')).status).toBe('unreachable')
})
