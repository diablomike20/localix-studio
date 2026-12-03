import { expect } from '@playwright/test'

export const button = (page, name) => page.getByRole('button', { name, exact: true })

async function editor(page) {
  await button(page, 'Files').click()
  const sourceFolder = page.getByRole('treeitem').filter({ hasText: /^src$/ })
  const release = page.getByRole('treeitem').filter({ hasText: /^release\.ts$/ })
  // The tree restores its folds as it loads, so a fold read too early is clicked shut again.
  await expect(async () => {
    if (!(await release.isVisible())) await sourceFolder.click()
    await release.dblclick({ timeout: 1000 })
  }).toPass()
  await page.locator('.monaco-editor').waitFor({ state: 'visible' })
  await button(page, 'Files').click()
  await button(page, 'Terminal').click()
  const terminalTab = page.getByRole('tab', { name: 'Terminal', exact: true })
  const fileTab = page.getByRole('tab', { name: 'release.ts', exact: true })
  // Reorder within the main column. Files and terminals share its full height.
  await terminalTab.dragTo(fileTab, { targetPosition: { x: 8, y: 12 } })
  if (
    await page.locator('[aria-label="Resize editor panes"][aria-orientation="horizontal"]').count()
  )
    throw new Error('The workspace must not stack editor panels.')
  await terminalTab.click({ button: 'right' })
  if (await page.getByRole('menuitem', { name: /^Split (Down|Right)/ }).count())
    throw new Error('The workspace must not offer arbitrary panel splits.')
  await page.keyboard.press('Escape')
  const vertical = page.locator(
    '[role="separator"][aria-label="Resize editor panes"][aria-orientation="vertical"]',
  )
  await vertical.press('ArrowRight')
  await terminalTab.click()
  const input = page.getByRole('textbox', { name: 'Terminal input' })
  await input.fill('clear; bun test src/release.test.ts')
  await input.press('Enter')
  await page
    .getByText(/2 pass/)
    .first()
    .waitFor()
}

export async function compose(page, scenario) {
  if (scenario === 'editor-completion')
    return (await import('./editor-completion.mjs')).composeEditorCompletion(page)
  if (scenario === 'visual-feedback')
    return (await import('./visual-feedback.mjs')).composeVisualFeedback(page)
  if (scenario === 'settings-strip')
    return (await import('./settings-strip.mjs')).composeSettingsStrip(page)
  if (scenario.startsWith('store'))
    return (await import('./store.mjs')).composeStore(page, scenario)
  if (scenario === 'browser-preview') {
    await button(page, 'Browser').click()
    const address = page.getByRole('combobox', { name: 'Browser address', exact: true })
    await address.fill('http://127.0.0.1:5160')
    await address.press('Enter')
    const preview = page.frameLocator('iframe[title^="http://127.0.0.1:5160"]')
    await preview.getByRole('heading', { name: 'A clear path to the next release.' }).waitFor()
    await button(page, 'Just browse').click()
    await preview.getByRole('button', { name: 'Review release', exact: true }).click()
    await preview.getByText('Ready for review', { exact: true }).waitFor()
  } else if (scenario === 'palette') {
    await page.keyboard.press('F1')
    await page.getByRole('dialog').getByRole('combobox').fill('terminal')
  } else if (scenario === 'first-run') {
    await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor()
  } else if (scenario === 'terminal-error') {
    await button(page, 'Terminal').click()
    await button(page, 'Maximize panel').first().click()
    const input = page.getByRole('textbox', { name: 'Terminal input' })
    await input.fill('printf "Error: release configuration is missing\\n"; exit 17')
    await input.press('Enter')
    await page.locator('[data-slot="terminal-pane"][data-terminal-exited="true"]').waitFor()
  } else if (scenario === 'editor') {
    await editor(page)
  } else {
    throw new Error(`No composition for ${scenario}`)
  }
}
