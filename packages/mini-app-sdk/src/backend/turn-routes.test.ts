import { describe, expect, test } from 'bun:test'
import { Hono } from 'hono'

import type { TableRef } from './agent-turn'
import type { MiniAppRouteContext, MiniAppRouteScope } from './http'
import { tableAnswer } from './turn-routes'

class MoveRefused extends Error {}

/** One route over `action`, called the way the host calls it: the scope as `c.env`. */
function call(
  action: (table: TableRef) => Promise<{ secret: string; shown: string }>,
  projectId?: string,
) {
  const answer = tableAnswer({
    missing: { code: 'no_table', message: 'This board belongs to no project.' },
    refused: { error: MoveRefused, code: 'move_refused' },
    view: (game: { secret: string; shown: string }) => ({ shown: game.shown }),
  })
  const app = new Hono<MiniAppRouteContext>().post('/game', (c) => answer(c, action))
  const scope: MiniAppRouteScope = {
    userId: 'u1',
    projectId: projectId ?? '',
    cwd: '/',
  }
  return app.request('/game', { method: 'POST' }, scope)
}

describe('a table answer', () => {
  test('acts for the project table and answers with the view of the new game', async () => {
    const tables: TableRef[] = []
    const response = await call(async (table) => {
      tables.push(table)
      return { secret: 'fleet', shown: 'board' }
    }, 's1')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ shown: 'board' })
    expect(tables).toEqual([{ userId: 'u1', projectId: 's1' }])
  })

  test('outside a project there is no table, and nothing is touched', async () => {
    let touched = false
    const response = await call(async () => {
      touched = true
      return { secret: '', shown: '' }
    })
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      error: { code: 'no_table', message: 'This board belongs to no project.' },
    })
    expect(touched).toBe(false)
  })

  test('the rules’ refusal answers 409 with their sentence; anything else is unavailable', async () => {
    const refused = await call(async () => {
      throw new MoveRefused('Ke2 is not a legal move here.')
    }, 's1')
    expect(refused.status).toBe(409)
    expect(await refused.json()).toEqual({
      error: { code: 'move_refused', message: 'Ke2 is not a legal move here.' },
    })
    const failed = await call(async () => {
      throw new Error('disk full')
    }, 's1')
    expect(failed.status).toBe(503)
    expect(await failed.json()).toEqual({
      error: { code: 'game_unavailable', message: 'The game could not be saved. Try again.' },
    })
  })
})
