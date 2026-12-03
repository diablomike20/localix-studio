import { test, expect } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { capturePlan } from './plan.mjs'
import { compose } from './scenarios.mjs'
import { verifyEvidence } from './evidence.mjs'
import { captureRoot, fixtureFile, uiOrigin, verifyDemoRuntime } from './runtime.mjs'

test.beforeAll(async () => {
  await verifyDemoRuntime()
})
for (const [key, spec] of Object.entries(capturePlan)) {
  test(key, async ({ page }, testInfo) => {
    test.skip(
      Boolean(spec.requires && process.env[spec.requires] !== '1'),
      `Enable ${spec.requires} with its isolated dependency first.`,
    )
    if (spec.timeout) test.setTimeout(spec.timeout)
    if (spec.scenario.startsWith('store')) await (await import('./store-seed.mjs')).seedStore()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    // Product captures are dark only: every picture the docs, the README and the site show is the
    // dark theme. A review run may ask for another size (`LOCALIX_CAPTURE_VIEWPORT=900x800`).
    await page.addInitScript(() => localStorage.setItem('sandbox_theme', 'dark'))
    const size = process.env.LOCALIX_CAPTURE_VIEWPORT?.match(/^(\d+)x(\d+)$/)
    if (size) await page.setViewportSize({ width: Number(size[1]), height: Number(size[2]) })
    // Setup opens by itself until it has been closed once on a device; a capture is not a first
    // launch, and the open dialog covered every surface a scenario reached for.
    if (!spec.firstRun)
      await page.addInitScript(() => localStorage.setItem('localix.setup.done', '1'))
    if (spec.firstRun) {
      // No saved UI state, cleared once so a reload inside the scenario keeps what it wrote.
      await page.addInitScript(() => {
        if (sessionStorage.getItem('capture_first_run')) return
        localStorage.clear()
        sessionStorage.setItem('capture_first_run', '1')
      })
      await page.goto(`${uiOrigin}/#/`)
    } else {
      // The workspace opens at home, or on the fixture project, whose Files, Terminal and Browser
      // the scenario opens from their buttons. A capture needs no conversation.
      const fixture = JSON.parse(await fs.readFile(fixtureFile, 'utf8'))
      await page.goto(
        spec.start === 'home' ? `${uiOrigin}/#/` : `${uiOrigin}/#/project/${fixture.projectId}`,
      )
      await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
    }
    await compose(page, spec.scenario)
    await verifyEvidence(page, spec.scenario)
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    if (!spec.preservePointer) await page.mouse.move(10, 10)
    await page.waitForTimeout(650)
    expect(errors).toEqual([])
    const date = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
    const root = process.env.LOCALIX_CAPTURE_RUN || path.join(captureRoot, 'review')
    const target = path.join(root, `${key}--${date}.png`)
    await fs.mkdir(path.dirname(target), { recursive: true })
    await page.screenshot({ path: target, animations: 'disabled' })
    await testInfo.attach(key, { path: target, contentType: 'image/png' })
    await fs.writeFile(
      `${target}.json`,
      JSON.stringify({ key, date, purpose: spec.purpose, passed: true }),
    )
  })
}
