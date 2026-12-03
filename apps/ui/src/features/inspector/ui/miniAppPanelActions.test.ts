import { describe, expect, test } from 'bun:test'

import {
  createPanelActions,
  registerPanelAction,
  clearPanelActions,
} from '@/shared/contrib/miniAppPanelActions'

/**
 * The capability-limited action table bridged panels may invoke. `sendPrompt`
 * must keep its guard (non-empty text); it surfaces as a thrown error so the
 * bridge can post a correlated `error`.
 */

const ctx = { miniAppName: 'sample-mini-app', projectId: '', panelName: 'demo' }

function makeDeps() {
  const prompts: string[] = []
  return {
    prompts,
    deps: {
      sendPrompt: (text: string) => {
        prompts.push(text)
      },
    },
  }
}

describe('createPanelActions', () => {
  test('ping echoes its payload (and defaults to "pong")', async () => {
    const { deps } = makeDeps()
    const actions = createPanelActions(deps)
    expect(await actions.get('ping')!({ a: 1 }, ctx)).toEqual({ a: 1 })
    expect(await actions.get('ping')!(undefined, ctx)).toBe('pong')
  })

  test('sendPrompt trims and puts the text into the composer', async () => {
    const { deps, prompts } = makeDeps()
    const actions = createPanelActions(deps)
    const result = await actions.get('sendPrompt')!({ text: '  run the tests  ' }, ctx)
    expect(result).toEqual({ sent: true })
    expect(prompts).toEqual(['run the tests'])
  })

  test('sendPrompt accepts a bare string payload', async () => {
    const { deps, prompts } = makeDeps()
    await createPanelActions(deps).get('sendPrompt')!('hello', ctx)
    expect(prompts).toEqual(['hello'])
  })

  test('sendPrompt GUARDS: blank text throws and nothing is sent', () => {
    const { deps, prompts } = makeDeps()
    const actions = createPanelActions(deps)
    expect(() => actions.get('sendPrompt')!({ text: '   ' }, ctx)).toThrow('non-empty')
    expect(prompts).toEqual([])
  })

  test('getContext returns the theme + view identity (no secrets)', async () => {
    const actions = createPanelActions({ ...makeDeps().deps, getTheme: () => 'light' })
    expect(await actions.get('getContext')!(undefined, ctx)).toEqual({
      theme: 'light',
      miniApp: 'sample-mini-app',
      projectId: '',
      view: 'demo',
    })
  })

  test('callBackend binds the mounted mini app, project and view', async () => {
    const calls: unknown[] = []
    const actions = createPanelActions({
      ...makeDeps().deps,
      invokeMiniAppBackend: async (input) => {
        calls.push(input)
        return { ok: true }
      },
    })
    expect(
      await actions.get('callBackend')!(
        { action: 'load.dashboard', payload: { page: 2 } },
        {
          ...ctx,
          projectId: 'project-1',
        },
      ),
    ).toEqual({ ok: true })
    expect(calls).toEqual([
      {
        app: 'sample-mini-app',
        projectId: 'project-1',
        viewId: 'demo',
        action: 'load.dashboard',
        payload: { page: 2 },
      },
    ])
  })

  test('callBackend rejects malformed actions before crossing the host boundary', () => {
    const actions = createPanelActions(makeDeps().deps)
    expect(actions.get('callBackend')!({ action: '../other-mini-app' }, ctx)).rejects.toThrow(
      'valid non-empty',
    )
  })

  test('getViewState/setViewState round-trip through the injected store, scoped per view', async () => {
    const store = new Map<string, unknown>()
    const deps = {
      ...makeDeps().deps,
      readViewState: (scope: string) => store.get(scope) ?? null,
      writeViewState: (scope: string, value: unknown) => void store.set(scope, value),
    }
    const actions = createPanelActions(deps, 'sample-mini-app')
    expect(await actions.get('getViewState')!(undefined, ctx)).toBeNull()
    expect(await actions.get('setViewState')!({ tab: 2 }, ctx)).toEqual({ saved: true })
    expect(await actions.get('getViewState')!(undefined, ctx)).toEqual({ tab: 2 })
    // The scope embeds mini app+view, so another view's slot is untouched.
    expect(store.size).toBe(1)
    expect([...store.keys()][0]).toContain('sample-mini-app')
  })

  test('view state is ISOLATED per (mini app, view) — no cross-mini-app read', async () => {
    const store = new Map<string, unknown>()
    const deps = {
      ...makeDeps().deps,
      readViewState: (scope: string) => store.get(scope) ?? null,
      writeViewState: (scope: string, value: unknown) => void store.set(scope, value),
    }
    const xCtx = { miniAppName: 'mini-app-x', projectId: '', panelName: 'view' }
    const yCtx = { miniAppName: 'mini-app-y', projectId: '', panelName: 'view' }
    await createPanelActions(deps, 'mini-app-x').get('setViewState')!({ secret: 'x' }, xCtx)
    // Y invokes getViewState with its OWN context → sees nothing of X's.
    expect(
      await createPanelActions(deps, 'mini-app-y').get('getViewState')!(undefined, yCtx),
    ).toBeNull()
    expect(
      await createPanelActions(deps, 'mini-app-x').get('getViewState')!(undefined, xCtx),
    ).toEqual({
      secret: 'x',
    })
  })

  test('the read-only context built-ins are available to EVERY mini app (authz unchanged)', () => {
    const anon = createPanelActions(makeDeps().deps)
    const scoped = createPanelActions(makeDeps().deps, 'anyMiniApp')
    for (const table of [anon, scoped]) {
      expect(table.get('getContext')).toBeDefined()
      expect(table.get('getViewState')).toBeDefined()
      expect(table.get('setViewState')).toBeDefined()
    }
  })

  test("a mini app's registered actions extend ITS table, but built-ins win a collision", async () => {
    registerPanelAction('sample-mini-app', 'customAction', () => 'custom-result')
    registerPanelAction('sample-mini-app', 'ping', () => 'shadowed!')
    const { deps } = makeDeps()
    const actions = createPanelActions(deps, 'sample-mini-app')
    expect(await actions.get('customAction')!(undefined, ctx)).toBe('custom-result')
    // A mini app registration must NOT shadow a built-in capability.
    expect(await actions.get('ping')!(undefined, ctx)).toBe('pong')
    clearPanelActions('sample-mini-app')
  })

  test('AUTHZ: a mini app cannot invoke another mini app’s custom action', async () => {
    registerPanelAction('mini-app-x', 'secretX', () => 'x-only')
    registerPanelAction('mini-app-y', 'secretY', () => 'y-only')
    const { deps } = makeDeps()
    // X's table sees X's action but NOT Y's, and vice versa.
    const tableX = createPanelActions(deps, 'mini-app-x')
    const tableY = createPanelActions(deps, 'mini-app-y')
    expect(await tableX.get('secretX')!(undefined, ctx)).toBe('x-only')
    expect(tableX.get('secretY')).toBeUndefined()
    expect(await tableY.get('secretY')!(undefined, ctx)).toBe('y-only')
    expect(tableY.get('secretX')).toBeUndefined()
    // Built-ins remain available to every mini app.
    expect(tableX.get('ping')).toBeDefined()
    expect(tableY.get('ping')).toBeDefined()
    clearPanelActions('mini-app-x')
    clearPanelActions('mini-app-y')
  })

  test('clearPanelActions drops a mini app’s custom actions (disable/uninstall)', async () => {
    registerPanelAction('gone', 'act', () => 'v')
    expect(createPanelActions(makeDeps().deps, 'gone').get('act')).toBeDefined()
    clearPanelActions('gone')
    expect(createPanelActions(makeDeps().deps, 'gone').get('act')).toBeUndefined()
  })

  test('with no miniAppName, only the built-ins are available (no custom actions)', async () => {
    registerPanelAction('someMiniApp', 'act', () => 'v')
    const actions = createPanelActions(makeDeps().deps)
    expect(actions.get('act')).toBeUndefined()
    expect(actions.get('ping')).toBeDefined()
    clearPanelActions('someMiniApp')
  })
})
