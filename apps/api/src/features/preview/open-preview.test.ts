import { describe, expect, test } from 'bun:test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tempDirPerTest } from '@localixai/testing'

import { openPreview } from './open-preview'

const temp = tempDirPerTest('open-preview')

async function project() {
  const dir = temp()
  await mkdir(join(dir, 'site', 'pages'), { recursive: true })
  await writeFile(join(dir, 'site', 'pages', 'index.html'), '<h1>hi</h1>')
  return dir
}

describe('opening a preview', () => {
  test('a file inside the project is served from its folder', async () => {
    const dir = await project()
    const result = await openPreview({ projectDir: dir, url: 'site/pages/index.html', scope: 's' })
    expect(result).toMatchObject({ ok: true, servedFile: 'index.html', frameBlocked: false })
    if (!result.ok) return
    expect(result.rootDir).toBe(join(dir, 'site', 'pages'))
    expect(result.url).toStartWith('http://localhost:')
    expect(await (await fetch(result.url)).text()).toContain('hi')
  })

  test('a root inside the project serves the page with its path from that root', async () => {
    const dir = await project()
    const result = await openPreview({
      projectDir: dir,
      url: join(dir, 'site', 'pages', 'index.html'),
      root: 'site',
      scope: 's',
    })
    expect(result).toMatchObject({ ok: true, servedFile: 'pages/index.html' })
  })

  test('a file outside the project is refused, so no folder outside it is served', async () => {
    const dir = await project()
    const result = await openPreview({
      projectDir: join(dir, 'site'),
      url: '../../etc/passwd',
      scope: 's',
    })
    expect(result).toMatchObject({ ok: false })
  })

  test('a root outside the project is refused', async () => {
    const dir = await project()
    const result = await openPreview({
      projectDir: join(dir, 'site'),
      url: 'pages/index.html',
      root: '..',
      scope: 's',
    })
    expect(result).toEqual({
      ok: false,
      reason: 'The preview root must stay inside the project folder.',
    })
  })

  test('the same target in the same scope reopens the same tab, with a newer version', async () => {
    const dir = await project()
    const first = await openPreview({ projectDir: dir, url: 'https://example.test/a', scope: 's' })
    const again = await openPreview({ projectDir: dir, url: 'https://example.test/b', scope: 's' })
    const elsewhere = await openPreview({
      projectDir: dir,
      url: 'https://example.test/a',
      scope: 't',
    })
    if (!first.ok || !again.ok || !elsewhere.ok) throw new Error('expected previews')
    expect(again.previewId).toBe(first.previewId)
    expect(again.version).toBeGreaterThan(first.version)
    expect(elsewhere.previewId).not.toBe(first.previewId)
  })

  test("the app's own origin and other protocols are refused", async () => {
    const dir = await project()
    expect(
      await openPreview({ projectDir: dir, url: 'http://tauri.localhost/', scope: 's' }),
    ).toMatchObject({ ok: false })
    expect(await openPreview({ projectDir: dir, url: 'ftp://host/x', scope: 's' })).toMatchObject({
      ok: false,
    })
  })
})
