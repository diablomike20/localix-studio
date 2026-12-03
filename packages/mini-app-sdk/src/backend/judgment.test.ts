import { describe, expect, test } from 'bun:test'
import type { MiniAppContext } from './context'
import type { MiniAppWakeRequest } from './host-services'
import { askAgent } from './judgment'

const chat = { userId: 'me', projectId: 'p1' }
const withHost = (host?: Partial<NonNullable<MiniAppContext['host']>>) =>
  ({ host }) as MiniAppContext

describe('askAgent', () => {
  test('starts a turn in the project chat with the message and the tools to answer with', async () => {
    const woken: MiniAppWakeRequest[] = []
    const ctx = withHost({
      wake: async (request) => {
        woken.push(request)
        return { status: 'delivered' }
      },
    })

    const outcome = await askAgent(ctx, {
      ...chat,
      message: 'The person finished the workout.',
      tools: ['log_workout'],
    })

    expect(outcome).toEqual({ status: 'delivered' })
    expect(woken).toEqual([
      {
        userId: 'me',
        projectId: 'p1',
        message: 'The person finished the workout.',
        tools: ['log_workout'],
      },
    ])
  })

  test('says why when this load cannot wake a chat, instead of throwing', async () => {
    expect(await askAgent(withHost(undefined), { ...chat, message: 'Hello' })).toEqual({
      status: 'missed',
      reason: 'This app cannot wake a chat here.',
    })
  })
})
