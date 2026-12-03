import { describe, expect, test } from 'bun:test'
import { createInstaller, type InstallResult } from './install'

/**
 * A person who never installed localixd opens Studio: the chat must start without a step of
 * theirs, as Localix Code for VS Code does. The missing screen with its buttons is only for an
 * install that failed.
 */
function harness(results: InstallResult[]) {
  const steps: (string | null)[] = []
  const shown: string[][] = []
  let installs = 0
  let starts = 0
  const installer = createInstaller({
    run: async () => {
      installs += 1
      return results.shift() ?? { ok: true }
    },
    setup: (step) => steps.push(step),
    start: async () => {
      starts += 1
    },
    showMissing: (searched) => shown.push([...searched]),
    log: { warn: () => undefined, info: () => undefined },
  })
  return {
    installer,
    steps,
    shown,
    counts: () => ({ installs, starts }),
  }
}

describe('installing localixd', () => {
  test('the first time it is missing, it is installed at once, shown as a step, then started', async () => {
    const h = harness([{ ok: true }])
    await h.installer.missing(['/usr/local/bin/localixd'])
    expect(h.counts()).toEqual({ installs: 1, starts: 1 })
    expect(h.steps).toEqual(['Installing localixd…', null])
    expect(h.shown).toEqual([])
  })

  test('missing again after an install is the missing screen, not a second install', async () => {
    const h = harness([{ ok: false, error: 'curl: (6) Could not resolve host' }])
    await h.installer.missing(['/a'])
    await h.installer.missing(['/a'])
    expect(h.counts()).toEqual({ installs: 1, starts: 1 })
    expect(h.shown).toEqual([['/a']])
  })

  test('Install on the missing screen installs again and starts', async () => {
    const h = harness([{ ok: false, error: 'offline' }, { ok: true }])
    await h.installer.missing(['/a'])
    await h.installer.missing(['/a'])
    await h.installer.install()
    expect(h.counts()).toEqual({ installs: 2, starts: 2 })
    expect(h.steps).toEqual(['Installing localixd…', null, 'Installing localixd…', null])
  })

  test('a second Install while one runs is ignored', async () => {
    const h = harness([])
    await Promise.all([h.installer.install(), h.installer.install()])
    expect(h.counts().installs).toBe(1)
  })

  test('the step in progress is known, for a page that opens during the install', async () => {
    let seen: string | null = 'unset'
    const installer = createInstaller({
      run: async () => {
        seen = installer.step()
        return { ok: true }
      },
      setup: () => undefined,
      start: async () => undefined,
      showMissing: () => undefined,
      log: { warn: () => undefined, info: () => undefined },
    })
    await installer.install()
    expect(seen).toBe('Installing localixd…')
    expect(installer.step()).toBeNull()
  })
})
