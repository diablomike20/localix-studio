import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'

import { eventSocket } from '@/shared/api/eventSocket'
import { openChatView } from './chatView'

afterEach(() => mock.restore())

describe('a chat view', () => {
  it("names its window's project with every message, so its chats start in that folder", () => {
    const requests: unknown[] = []
    spyOn(eventSocket, 'request').mockImplementation(async (message) => {
      requests.push(message)
      return null as never
    })
    spyOn(eventSocket, 'onFrame').mockImplementation(() => () => {})
    spyOn(eventSocket, 'onReconnect').mockImplementation(() => () => {})
    const view = openChatView('chat-1', {
      project: 'PRJ-2',
      saved: null,
      save: () => {},
      onCommand: () => {},
      onError: () => {},
    })
    expect(requests).toEqual([
      { t: 'chat.page', view: 'chat-1', project: 'PRJ-2', message: { type: 'ready' } },
    ])
    view.dispose(false)
  })
})
