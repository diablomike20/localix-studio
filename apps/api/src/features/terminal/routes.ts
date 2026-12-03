import { Hono } from 'hono'
import { zValidator } from '../../lib/validator'
import { z } from 'zod'
import type { AppContext } from '../../app'
import { defaultErrorHandler } from '../../lib/http'
import { createTerminalRequestSchema, spawnTerminalRequestSchema } from './contracts'
import type { TerminalService } from './service'

/** REST surface for terminal lifecycle; the I/O stream rides the WS route (ws.ts). */
export function createTerminalRoutes(service: TerminalService) {
  const app = new Hono<AppContext>()

  const routes = app
    .post('/', zValidator('json', createTerminalRequestSchema), async (c) => {
      const info = await service.open(c.get('userId'), c.req.valid('json'))
      return c.json(info, 201)
    })
    // Run a command in a PTY pane (e.g. the preview panel relaunching a stopped dev
    // server). The UI adopts the returned terminalId to surface logs on demand.
    .post('/spawn', zValidator('json', spawnTerminalRequestSchema), async (c) => {
      const input = c.req.valid('json')
      const userId = c.get('userId')
      const session = await service.spawnCommand(userId, input)
      return c.json({ terminalId: session.id, cwd: session.cwd }, 201)
    })
    .get('/', (c) => c.json(service.list(c.get('userId')), 200))
    .delete('/:id', zValidator('param', z.object({ id: z.string() })), (c) => {
      const ok = service.close(c.get('userId'), c.req.valid('param').id)
      return c.json({ ok }, ok ? 200 : 404)
    })

  routes.onError(defaultErrorHandler)

  return routes
}
